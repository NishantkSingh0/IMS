from django.db import models
from django.conf import settings
import uuid


class Category(models.Model):
    """Product category model."""
    
    name = models.CharField(max_length=100)
    description = models.TextField(blank=True)
    image = models.ImageField(upload_to='categories/', blank=True, null=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    class Meta:
        verbose_name = 'Category'
        verbose_name_plural = 'Categories'
        ordering = ['name']
    
    def __str__(self):
        return self.name
    
    @property
    def product_count(self):
        return self.products.count()


class Supplier(models.Model):
    """Supplier/Vendor model."""
    
    name = models.CharField(max_length=200)
    contact_person = models.CharField(max_length=100, blank=True)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=15)
    alternate_phone = models.CharField(max_length=15, blank=True)
    address = models.TextField()
    city = models.CharField(max_length=100)
    state = models.CharField(max_length=100)
    pincode = models.CharField(max_length=10, blank=True)
    gst_number = models.CharField(max_length=20, blank=True)
    notes = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    class Meta:
        verbose_name = 'Supplier'
        verbose_name_plural = 'Suppliers'
        ordering = ['name']
    
    def __str__(self):
        return self.name


class Department(models.Model):
    """Factory department that consumes inventory through invoices."""

    name = models.CharField(max_length=150, unique=True)
    code = models.CharField(max_length=30, unique=True)
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Department'
        verbose_name_plural = 'Departments'
        ordering = ['name']

    def __str__(self):
        return self.name


class Product(models.Model):
    """Product model."""
    
    UNIT_CHOICES = [
        ('pcs', 'Pieces'),
        ('kg', 'Kilograms'),
        ('g', 'Grams'),
        ('l', 'Liters'),
        ('ml', 'Milliliters'),
        ('m', 'Meters'),
        ('box', 'Box'),
        ('pack', 'Pack'),
        ('dozen', 'Dozen'),
    ]
    
    sku = models.CharField(max_length=50, unique=True, blank=True, null=True)
    name = models.CharField(max_length=200)
    tally_name = models.CharField(max_length=150, blank=True, help_text='Tally product name for integration')
    description = models.TextField(blank=True)
    category = models.ForeignKey(Category, on_delete=models.SET_NULL, null=True, related_name='products')
    parent_product = models.ForeignKey(
        'self', on_delete=models.PROTECT, null=True, blank=True, related_name='price_variants',
        help_text='Original product when this item was created by a purchase price change'
    )

    # Pricing
    cost_price = models.DecimalField(max_digits=10, decimal_places=2)
    # Outward rate uplift collected on the first inward of this product (null = not set yet, 0 = none)
    wastage_percent = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)

    # Stock
    current_stock = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    min_stock_level = models.DecimalField(max_digits=10, decimal_places=2, default=10)
    unit = models.CharField(max_length=10, choices=UNIT_CHOICES, default='pcs')
    # Where the item is kept (rack/shelf/bin); collected on the first inward if not set yet
    location = models.CharField(max_length=100, null=True, blank=True)

    # Tax
    gst_rate = models.DecimalField(max_digits=5, decimal_places=2, default=18.00)
    hsn_code = models.CharField(max_length=20, blank=True)

    # Time of the latest inward or outward of this product
    last_movement_at = models.DateTimeField(null=True, blank=True, db_index=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    class Meta:
        verbose_name = 'Product'
        verbose_name_plural = 'Products'
        ordering = ['name']
    
    def __str__(self):
        return f"{self.name} ({self.sku})"
    
    def save(self, *args, **kwargs):
        if not self.sku:
            self.sku = f"SKU-{uuid.uuid4().hex[:8].upper()}"
        super().save(*args, **kwargs)
    
    @property
    def is_low_stock(self):
        return self.current_stock <= self.min_stock_level

    @property
    def stock_value(self):
        return self.current_stock * self.cost_price


class StockTransaction(models.Model):
    """Stock movement/transaction model."""
    
    TRANSACTION_TYPES = [
        ('in', 'Stock In'),
        ('out', 'Stock Out'),
        ('adjustment', 'Adjustment'),
        ('return', 'Return'),
        ('damage', 'Damage'),
        ('sale', 'Sale'),
    ]
    
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='stock_transactions')
    transaction_type = models.CharField(max_length=20, choices=TRANSACTION_TYPES)
    quantity = models.DecimalField(max_digits=10, decimal_places=2)
    previous_stock = models.DecimalField(max_digits=10, decimal_places=2)
    new_stock = models.DecimalField(max_digits=10, decimal_places=2)
    unit_price = models.DecimalField(max_digits=10, decimal_places=2, blank=True, null=True)
    reference = models.CharField(max_length=100, blank=True)  # Invoice number, PO number, etc.
    notes = models.TextField(blank=True)
    purchase = models.ForeignKey(
        'purchases.PurchaseInvoice', on_delete=models.SET_NULL, null=True, blank=True, related_name='stock_transactions'
    )
    outward = models.ForeignKey(
        'sales.Invoice', on_delete=models.SET_NULL, null=True, blank=True, related_name='stock_transactions'
    )
    performed_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    
    class Meta:
        verbose_name = 'Stock Transaction'
        verbose_name_plural = 'Stock Transactions'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['product', '-created_at'], name='stocktxn_product_created_idx'),
            models.Index(fields=['created_at'], name='stocktxn_created_idx'),
        ]
    
    def __str__(self):
        return f"{self.product.name} - {self.transaction_type} - {self.quantity}"


class LowStockAlert(models.Model):
    """Low stock alert model."""
    
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='low_stock_alerts')
    current_stock = models.IntegerField()
    min_stock_level = models.IntegerField()
    is_acknowledged = models.BooleanField(default=False)
    acknowledged_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    acknowledged_at = models.DateTimeField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    
    class Meta:
        verbose_name = 'Low Stock Alert'
        verbose_name_plural = 'Low Stock Alerts'
        ordering = ['-created_at']
    
    def __str__(self):
        return f"Low Stock: {self.product.name} ({self.current_stock})"
