from rest_framework import viewsets, status, permissions
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework.filters import SearchFilter, OrderingFilter
from django.db.models import Count, Q, Sum, F
from django.utils import timezone
from django.utils.dateparse import parse_date
from django.conf import settings
from django.core.cache import cache
from django.http import HttpResponse
import pandas as pd
from .history import HISTORY_TYPES, history_cutoff, prune_if_due
from .models import Category, Supplier, Department, Product, StockTransaction, LowStockAlert
from .serializers import (
    CategorySerializer, SupplierSerializer, SupplierListSerializer,
    DepartmentSerializer, DepartmentListSerializer,
    ProductSerializer, ProductListSerializer, StockTransactionSerializer,
    StockAdjustmentSerializer, LowStockAlertSerializer, StockHistorySerializer
)


def filter_by_date_range(queryset, field, params, from_key, to_key):
    """Filter a queryset by a local-date range given as YYYY-MM-DD query params (invalid values are ignored)."""
    date_from, date_to = parse_date(params.get(from_key) or ''), parse_date(params.get(to_key) or '')
    if date_from:
        queryset = queryset.filter(**{f'{field}__date__gte': date_from})
    if date_to:
        queryset = queryset.filter(**{f'{field}__date__lte': date_to})
    return queryset


class IsOwner(permissions.BasePermission):
    """Permission class for owner-only access."""
    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.role == 'owner'


class IsOwnerOrManager(permissions.BasePermission):
    """Permission class for owner/manager access."""
    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.role in ['owner', 'manager']


class CategoryViewSet(viewsets.ModelViewSet):
    """ViewSet for Category management."""

    queryset = Category.objects.all()
    serializer_class = CategorySerializer
    permission_classes = [IsAuthenticated]
    filter_backends = [SearchFilter, OrderingFilter]
    search_fields = ['name', 'description']
    ordering_fields = ['name', 'created_at']
    ordering = ['name']

    def get_permissions(self):
        if self.action in ['create', 'update', 'partial_update', 'destroy']:
            return [IsOwnerOrManager()]
        return [IsAuthenticated()]

    def list(self, request, *args, **kwargs):
        # Cache the serialized response for list view
        cache_key = 'categories_list'
        cached_data = cache.get(cache_key)
        if cached_data is not None:
            return Response(cached_data)

        queryset = self.filter_queryset(self.get_queryset())
        serializer = self.get_serializer(queryset, many=True)
        cache.set(cache_key, serializer.data, settings.CACHE_TIMEOUTS.get('categories', 3600))
        return Response(serializer.data)

    def perform_create(self, serializer):
        serializer.save()
        # Invalidate cache on create
        cache.delete('categories_list')

    def perform_update(self, serializer):
        serializer.save()
        # Invalidate cache on update
        cache.delete('categories_list')

    def perform_destroy(self, instance):
        instance.delete()
        # Invalidate cache on delete
        cache.delete('categories_list')
    
    @action(detail=True, methods=['get'])
    def products(self, request, pk=None):
        """Get all products in a category."""
        category = self.get_object()
        products = category.products.all()
        serializer = ProductListSerializer(products, many=True)
        return Response(serializer.data)


class SupplierViewSet(viewsets.ModelViewSet):
    """ViewSet for Supplier management."""

    queryset = Supplier.objects.all()
    permission_classes = [IsAuthenticated]
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_fields = ['city', 'state', 'is_active']
    search_fields = ['name', 'contact_person', 'email', 'phone', 'gst_number']
    ordering_fields = ['name', 'created_at']
    ordering = ['name']

    def get_serializer_class(self):
        if self.action == 'list':
            return SupplierListSerializer
        return SupplierSerializer

    def get_permissions(self):
        if self.action in ['create', 'update', 'partial_update', 'destroy']:
            return [IsOwnerOrManager()]
        return [IsAuthenticated()]

    def list(self, request, *args, **kwargs):
        # Searched/filtered requests (e.g. vendor autocomplete) must not use the shared cache
        if request.query_params:
            return super().list(request, *args, **kwargs)

        cache_key = 'suppliers_list'
        cached_data = cache.get(cache_key)
        if cached_data is not None:
            return Response(cached_data)

        queryset = self.filter_queryset(self.get_queryset())
        serializer = self.get_serializer(queryset, many=True)
        cache.set(cache_key, serializer.data, settings.CACHE_TIMEOUTS.get('suppliers', 3600))
        return Response(serializer.data)

    def perform_create(self, serializer):
        serializer.save()
        cache.delete('suppliers_list')

    def perform_update(self, serializer):
        serializer.save()
        cache.delete('suppliers_list')

    def perform_destroy(self, instance):
        instance.delete()
        cache.delete('suppliers_list')


class DepartmentViewSet(viewsets.ModelViewSet):
    """ViewSet for factory department management with JWT security."""

    queryset = Department.objects.all()
    permission_classes = [IsAuthenticated]
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_fields = ['is_active']
    search_fields = ['name', 'code', 'description']
    ordering_fields = ['name', 'code', 'created_at']
    ordering = ['name']

    def get_serializer_class(self):
        if self.action == 'list':
            return DepartmentListSerializer
        return DepartmentSerializer

    def get_permissions(self):
        """
        Custom permission handling:
        - All authenticated users can list and retrieve departments
        - Only managers and owners can create, update, delete departments
        """
        if self.action in ['list', 'retrieve']:
            return [IsAuthenticated()]
        elif self.action in ['create', 'update', 'partial_update', 'destroy']:
            return [IsOwnerOrManager()]
        return [IsAuthenticated()]
        return [IsAuthenticated()]

    def list(self, request, *args, **kwargs):
        # Cache the serialized response for list view
        cache_key = 'departments_list'
        cached_data = cache.get(cache_key)
        if cached_data is not None:
            return Response(cached_data)

        queryset = self.filter_queryset(self.get_queryset())
        serializer = self.get_serializer(queryset, many=True)
        cache.set(cache_key, serializer.data, settings.CACHE_TIMEOUTS.get('departments', 3600))
        return Response(serializer.data)

    def perform_create(self, serializer):
        # Add audit trail for department creation
        serializer.save()
        cache.delete('departments_list')
        self.log_activity('create', 'Department', serializer.instance.id, f"Created department: {serializer.instance.name}")

    def perform_update(self, serializer):
        # Add audit trail for department update
        serializer.save()
        cache.delete('departments_list')
        self.log_activity('update', 'Department', serializer.instance.id, f"Updated department: {serializer.instance.name}")

    def perform_destroy(self, instance):
        # Add audit trail for department deletion
        department_name = instance.name
        instance.delete()
        cache.delete('departments_list')
        self.log_activity('delete', 'Department', instance.id, f"Deleted department: {department_name}")

    def log_activity(self, action, model_name, object_id, description):
        """Log user activity for audit trail."""
        from staff.models import ActivityLog
        try:
            ActivityLog.objects.create(
                user=self.request.user,
                action=action,
                model_name=model_name,
                object_id=object_id,
                description=description,
                ip_address=self.get_client_ip(self.request),
                user_agent=self.request.META.get('HTTP_USER_AGENT', '')[:500]
            )
        except Exception:
            # Don't fail the main operation if logging fails
            pass

    def get_client_ip(self, request):
        """Get client IP address with proxy support."""
        x_forwarded_for = request.META.get('HTTP_X_FORWARDED_FOR')
        if x_forwarded_for:
            ip = x_forwarded_for.split(',')[0]
        else:
            ip = request.META.get('REMOTE_ADDR')
        return ip


class ProductViewSet(viewsets.ModelViewSet):
    """ViewSet for Product management."""

    queryset = Product.objects.select_related('category').all()
    permission_classes = [IsAuthenticated]
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_fields = ['category', 'unit']
    search_fields = ['name', 'tally_name', 'sku', 'description', 'location']
    ordering_fields = ['name', 'current_stock', 'created_at', 'last_movement_at']
    ordering = ['name']

    def get_queryset(self):
        # "Last updated" = latest inward/outward date
        return filter_by_date_range(super().get_queryset(), 'last_movement_at', self.request.query_params, 'updated_from', 'updated_to')

    def get_serializer_class(self):
        if self.action == 'list':
            return ProductListSerializer
        return ProductSerializer

    def get_permissions(self):
        if self.action in ['create']:
            return [IsOwner()]
        if self.action in ['update', 'partial_update', 'adjust_stock', 'destroy', 'export_excel', 'low_stock_export_excel', 'out_of_stock_export_excel', 'history']:
            return [IsOwnerOrManager()]
        return [IsAuthenticated()]

    def list(self, request, *args, **kwargs):
        # Only cache unfiltered first page (no search or filters applied)
        has_filters = any(request.query_params.get(key) for key in ['search', 'category', 'unit', 'updated_from', 'updated_to'])
        page = request.query_params.get('page')

        if not has_filters and (not page or page == '1'):
            cache_key = 'products_list_page1'
            cached_data = cache.get(cache_key)
            if cached_data is not None:
                return Response(cached_data)

            queryset = self.filter_queryset(self.get_queryset())
            page = self.paginate_queryset(queryset)
            if page is not None:
                serializer = self.get_serializer(page, many=True)
                response_data = self.get_paginated_response(serializer.data).data
                cache.set(cache_key, response_data, settings.CACHE_TIMEOUTS.get('products', 600))
                return Response(response_data)

            serializer = self.get_serializer(queryset, many=True)
            return Response(serializer.data)

        # For filtered/searched/paginated results, don't cache
        queryset = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(queryset)
        if page is not None:
            serializer = self.get_serializer(page, many=True)
            return self.get_paginated_response(serializer.data)

        serializer = self.get_serializer(queryset, many=True)
        return Response(serializer.data)

    def perform_create(self, serializer):
        serializer.save()
        cache.delete('products_list_page1')
        cache.delete('inventory_stats')

    def perform_update(self, serializer):
        serializer.save()
        cache.delete('products_list_page1')
        cache.delete('inventory_stats')

    def perform_destroy(self, instance):
        instance.delete()
        cache.delete('products_list_page1')
        cache.delete('inventory_stats')

    @action(detail=False, methods=['get'])
    def low_stock(self, request):
        """Get all low stock products (excluding out of stock)."""
        products = self.queryset.filter(
            current_stock__lte=F('min_stock_level'),
            current_stock__gt=0  # Exclude items with zero stock
        )
        serializer = ProductListSerializer(products, many=True)
        return Response(serializer.data)

    @action(detail=False, methods=['get'], url_path='low_stock/export_excel')
    def low_stock_export_excel(self, request):
        """Export low stock products to Excel (excluding out of stock)."""
        # Get low stock products (excluding out of stock)
        products = self.queryset.filter(
            current_stock__lte=F('min_stock_level'),
            current_stock__gt=0  # Exclude items with zero stock
        ).select_related('category')

        # Prepare data for Excel export
        data = []
        for product in products:
            data.append({
                'SKU_ID': product.sku or '',
                'Product_Name': product.name,
                'Tally_Name': product.tally_name or '',
                'Category': product.category.name if product.category else '',
                'Location': product.location or '',
                'Cost_Price': float(product.cost_price) if product.cost_price else 0,
                'Current_Stock': product.current_stock,
                'Unit': product.unit,
                'Minimum_Stock_Level': product.min_stock_level,
                'GST_Rate (%)': float(product.gst_rate) if product.gst_rate else 0,
                'Total_Stock_Price': float(product.current_stock * product.cost_price) if product.cost_price else 0,
            })

        # Create DataFrame
        df = pd.DataFrame(data)

        # Create Excel response
        response = HttpResponse(content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        response['Content-Disposition'] = 'attachment; filename="low_stock_products_export.xlsx"'

        # Write to Excel
        with pd.ExcelWriter(response, engine='openpyxl') as writer:
            df.to_excel(writer, sheet_name='Low Stock Products', index=False)

            # Auto-adjust column widths
            worksheet = writer.sheets['Low Stock Products']
            for idx, col in enumerate(df.columns, 1):
                max_length = max(
                    df[col].astype(str).apply(len).max(),
                    len(str(col))
                )
                worksheet.column_dimensions[chr(64 + idx)].width = min(max_length + 2, 50)

        return response

    @action(detail=False, methods=['get'])
    def out_of_stock(self, request):
        """Get all out of stock products."""
        products = self.queryset.filter(current_stock=0)
        serializer = ProductListSerializer(products, many=True)
        return Response(serializer.data)

    @action(detail=False, methods=['get'], url_path='out_of_stock/export_excel')
    def out_of_stock_export_excel(self, request):
        """Export out of stock products to Excel."""
        # Get out of stock products
        products = self.queryset.filter(
            current_stock=0
        ).select_related('category')

        # Prepare data for Excel export
        data = []
        for product in products:
            data.append({
                'SKU_ID': product.sku or '',
                'Product_Name': product.name,
                'Tally_Name': product.tally_name or '',
                'Category': product.category.name if product.category else '',
                'Location': product.location or '',
                'Cost_Price': float(product.cost_price) if product.cost_price else 0,
                'Current_Stock': product.current_stock,
                'Unit': product.unit,
                'Minimum_Stock_Level': product.min_stock_level,
                'GST_Rate (%)': float(product.gst_rate) if product.gst_rate else 0,
                'Total_Stock_Price': float(product.current_stock * product.cost_price) if product.cost_price else 0,
            })

        # Create DataFrame
        df = pd.DataFrame(data)

        # Create Excel response
        response = HttpResponse(content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        response['Content-Disposition'] = 'attachment; filename="out_of_stock_products_export.xlsx"'

        # Write to Excel
        with pd.ExcelWriter(response, engine='openpyxl') as writer:
            df.to_excel(writer, sheet_name='Out of Stock Products', index=False)

            # Auto-adjust column widths
            worksheet = writer.sheets['Out of Stock Products']
            for idx, col in enumerate(df.columns, 1):
                max_length = max(
                    df[col].astype(str).apply(len).max(),
                    len(str(col))
                )
                worksheet.column_dimensions[chr(64 + idx)].width = min(max_length + 2, 50)

        return response

    @action(detail=False, methods=['get'])
    def stats(self, request):
        """Get inventory statistics."""
        # Cache stats response
        cache_key = 'inventory_stats'
        cached_data = cache.get(cache_key)
        if cached_data is not None:
            return Response(cached_data)

        queryset = self.queryset

        stats = {
            'total_products': Product.objects.count(),
            'low_stock_count': queryset.filter(
                current_stock__lte=F('min_stock_level'),
                current_stock__gt=0  # Exclude out of stock from low stock count
            ).count(),
            'out_of_stock_count': queryset.filter(current_stock=0).count(),
            'total_stock_value': queryset.aggregate(
                total=Sum(F('current_stock') * F('cost_price'))
            )['total'] or 0,
            'total_categories': Category.objects.count(),
            'total_suppliers': Supplier.objects.count(),
        }
        cache.set(cache_key, stats, settings.CACHE_TIMEOUTS.get('stats', 60))
        return Response(stats)
    
    @action(detail=True, methods=['post'])
    def adjust_stock(self, request, pk=None):
        """Adjust stock for a product."""
        product = self.get_object()
        serializer = StockAdjustmentSerializer(data={
            'product_id': product.id,
            **request.data
        })

        if serializer.is_valid():
            data = serializer.validated_data
            quantity = data['quantity']
            transaction_type = data['transaction_type']

            previous_stock = product.current_stock

            if transaction_type in ['in', 'return']:
                product.current_stock += quantity
            elif transaction_type in ['out', 'damage', 'sale']:
                if product.current_stock < quantity:
                    return Response(
                        {'error': 'Insufficient stock'},
                        status=status.HTTP_400_BAD_REQUEST
                    )
                product.current_stock -= quantity
            else:  # adjustment
                product.current_stock = quantity

            product.save()

            # Invalidate product and inventory stats caches
            cache.delete('products_list_page1')
            cache.delete('inventory_stats')
            cache.delete('inventory_stats')

            # Create stock transaction record
            StockTransaction.objects.create(
                product=product,
                transaction_type=transaction_type,
                quantity=quantity,
                previous_stock=previous_stock,
                new_stock=product.current_stock,
                unit_price=data.get('unit_price'),
                reference=data.get('reference', ''),
                notes=data.get('notes', ''),
                performed_by=request.user
            )

            # Create low stock alert if needed
            if product.is_low_stock:
                LowStockAlert.objects.get_or_create(
                    product=product,
                    is_acknowledged=False,
                    defaults={
                        'current_stock': product.current_stock,
                        'min_stock_level': product.min_stock_level
                    }
                )

            return Response(ProductSerializer(product).data)

        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=False, methods=['get'])
    def export_excel(self, request):
        """Export products to Excel with optional filters."""
        # Apply filters if provided
        queryset = self.filter_queryset(self.get_queryset())
        products = queryset.select_related('category').all()

        # Prepare data for Excel export
        data = []
        for product in products:
            data.append({
                'SKU_ID': product.sku or '',
                'Product_Name': product.name,
                'Tally_Name': product.tally_name or '',
                'Category': product.category.name if product.category else '',
                'Location': product.location or '',
                'Cost_Price': float(product.cost_price) if product.cost_price else 0,
                'Current_Stock': product.current_stock,
                'Unit': product.unit,
                'Minimum_Stock_Level': product.min_stock_level,
                'GST_Rate (%)': float(product.gst_rate) if product.gst_rate else 0,
                'Total_Stock_Price': float(product.current_stock * product.cost_price) if product.cost_price else 0,
                'Low_Stock': 'Yes' if product.is_low_stock else 'No',
                'Last_Updated': timezone.localtime(product.last_movement_at).strftime('%d-%m-%Y') if product.last_movement_at else '',
            })

        # Create DataFrame
        df = pd.DataFrame(data)

        # Create Excel response
        response = HttpResponse(content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        response['Content-Disposition'] = 'attachment; filename="products_export.xlsx"'

        # Write to Excel
        with pd.ExcelWriter(response, engine='openpyxl') as writer:
            df.to_excel(writer, sheet_name='Products', index=False)

            # Auto-adjust column widths
            worksheet = writer.sheets['Products']
            for idx, col in enumerate(df.columns, 1):
                max_length = max(
                    df[col].astype(str).apply(len).max(),
                    len(str(col))
                )
                worksheet.column_dimensions[chr(64 + idx)].width = min(max_length + 2, 50)

        return response

    @action(detail=True, methods=['get'])
    def history(self, request, pk=None):
        """Inward/outward movements of a product within the retention window, with a stock summary."""
        prune_if_due()
        product = self.get_object()
        movements = (
            StockTransaction.objects
            .filter(product=product, transaction_type__in=HISTORY_TYPES, created_at__gte=history_cutoff())
            .select_related('purchase', 'outward__department', 'performed_by')
            .order_by('-created_at', '-id')
        )
        movement = request.query_params.get('movement')
        if movement in ('inward', 'outward'):
            movements = movements.filter(transaction_type='in' if movement == 'inward' else 'sale')
        movements = filter_by_date_range(movements, 'created_at', request.query_params, 'date_from', 'date_to')

        totals = movements.aggregate(
            total_in=Sum('quantity', filter=Q(transaction_type='in')),
            total_out=Sum('quantity', filter=Q(transaction_type='sale')),
            count=Count('id'),
        )
        oldest = movements.order_by('created_at', 'id').first()
        summary = {
            'opening_stock': oldest.previous_stock if oldest else product.current_stock,
            'total_in': totals['total_in'] or 0,
            'total_out': totals['total_out'] or 0,
            'current_stock': product.current_stock,
            'count': totals['count'],
        }

        # Paginate with the count from the aggregate above instead of counting the rows again
        try:
            page_number = max(1, int(request.query_params.get('page') or 1))
        except (TypeError, ValueError):
            page_number = 1
        page_size = self.paginator.page_size or 20
        start = (page_number - 1) * page_size
        rows = list(movements[start:start + page_size])
        return Response({
            'count': totals['count'],
            'next': f'?page={page_number + 1}' if start + len(rows) < totals['count'] else None,
            'previous': f'?page={page_number - 1}' if page_number > 1 else None,
            'results': StockHistorySerializer(rows, many=True).data,
            'product': ProductListSerializer(product).data,
            'summary': summary,
        })


class StockTransactionViewSet(viewsets.ReadOnlyModelViewSet):
    """ViewSet for StockTransaction (read-only)."""
    
    queryset = StockTransaction.objects.select_related('product', 'performed_by').all()
    serializer_class = StockTransactionSerializer
    permission_classes = [IsAuthenticated]
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_fields = ['product', 'transaction_type', 'performed_by']
    search_fields = ['product__name', 'reference', 'notes']
    ordering = ['-created_at']
    
    @action(detail=False, methods=['get'])
    def by_product(self, request):
        """Get stock transactions for a specific product."""
        product_id = request.query_params.get('product_id')
        if not product_id:
            return Response({'error': 'product_id is required'}, status=status.HTTP_400_BAD_REQUEST)
        
        transactions = self.queryset.filter(product_id=product_id)[:50]
        serializer = self.get_serializer(transactions, many=True)
        return Response(serializer.data)


class LowStockAlertViewSet(viewsets.ModelViewSet):
    """ViewSet for LowStockAlert management."""
    
    queryset = LowStockAlert.objects.select_related('product', 'acknowledged_by').all()
    serializer_class = LowStockAlertSerializer
    permission_classes = [IsAuthenticated]
    filter_backends = [DjangoFilterBackend, OrderingFilter]
    filterset_fields = ['is_acknowledged']
    ordering = ['-created_at']

    @action(detail=False, methods=['get'])
    def unacknowledged(self, request):
        """Get unacknowledged low stock alerts."""
        alerts = self.queryset.filter(is_acknowledged=False)
        serializer = self.get_serializer(alerts, many=True)
        return Response(serializer.data)

    @action(detail=True, methods=['post'])
    def acknowledge(self, request, pk=None):
        """Acknowledge a low stock alert."""
        alert = self.get_object()
        alert.is_acknowledged = True
        alert.acknowledged_by = request.user
        alert.acknowledged_at = timezone.now()
        alert.save()
        return Response(self.get_serializer(alert).data)
