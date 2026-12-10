import { useState, useEffect } from 'react';
import { inventoryAPI } from '../services/api';
import toast from 'react-hot-toast';
import { format } from 'date-fns';
import { FiSearch, FiPlus, FiEdit2, FiFilter, FiX, FiPackage, FiDownload, FiTrash2, FiClock, FiCalendar } from 'react-icons/fi';
import ConfirmModal from '../components/ConfirmModal';
import ProductHistoryModal from '../components/stock/ProductHistoryModal';
import { useAuth } from '../context/AuthContext';

const Products = () => {
  const { user } = useAuth();
  const canAdjust = user?.role === 'owner' || user?.role === 'manager';
  const isOwner = user?.role === 'owner';
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [updatedFrom, setUpdatedFrom] = useState('');
  const [updatedTo, setUpdatedTo] = useState('');
  const [historyProduct, setHistoryProduct] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, onConfirm: null, title: '', message: '' });
  const [formData, setFormData] = useState({
    name: '',
    sku: '',
    tally_name: '',
    category: '',
    cost_price: '',
    current_stock: '',
    min_stock_level: '10',
    gst_rate: '18',
    wastage_percent: '0',
    location: '',
    unit: 'pcs',
    description: '',
  });
  const [pagination, setPagination] = useState({
    count: 0,
    next: null,
    previous: null,
    currentPage: 1,
    totalPages: 1,
  });
  useEffect(() => {
    fetchCategories();
  }, []);

  // Changing a filter always goes back to the first page; the fetch is debounced
  const updateFilter = (setter) => (e) => {
    setter(e.target.value);
    setPagination((prev) => (prev.currentPage === 1 ? prev : { ...prev, currentPage: 1 }));
  };
  const changeSearch = updateFilter(setSearchQuery);
  const changeCategory = updateFilter(setSelectedCategory);
  const changeUpdatedFrom = updateFilter(setUpdatedFrom);
  const changeUpdatedTo = updateFilter(setUpdatedTo);
  const clearDates = () => {
    setUpdatedFrom('');
    setUpdatedTo('');
    setPagination((prev) => (prev.currentPage === 1 ? prev : { ...prev, currentPage: 1 }));
  };

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => fetchProducts(pagination.currentPage, () => cancelled), 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, selectedCategory, updatedFrom, updatedTo, pagination.currentPage]);

  // Filters shared by the product list and the Excel export
  const filterParams = () => {
    const params = {};
    if (searchQuery) params.search = searchQuery;
    if (selectedCategory) params.category = selectedCategory;
    if (updatedFrom) params.updated_from = updatedFrom;
    if (updatedTo) params.updated_to = updatedTo;
    return params;
  };

  const fetchProducts = async (page = 1, isStale = () => false) => {
    setLoading(true);
    try {
      const params = { 
        ...filterParams(),
        page,
        page_size: 20
      };
      
      const response = await inventoryAPI.getProducts(params);
      if (isStale()) return;
      const data = response.data;
      
      if (data.results) {
        setProducts(data.results);
        setPagination(prev => ({
          ...prev,
          count: data.count,
          next: data.next,
          previous: data.previous,
          totalPages: Math.ceil(data.count / 20),
        }));
      } else {
        setProducts(data);
        setPagination(prev => ({
          ...prev,
          count: data.length,
          next: null,
          previous: null,
          totalPages: 1,
        }));
      }
    } catch (error) {
      if (!isStale()) toast.error('Failed to fetch products');
    } finally {
      if (!isStale()) setLoading(false);
    }
  };

  const fetchCategories = async () => {
    try {
      const response = await inventoryAPI.getCategories();
      setCategories(response.data.results || response.data);
    } catch (error) {
      console.error('Error fetching categories:', error);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      // Convert gst_rate to number before sending to backend
      const submissionData = {
        ...formData,
        gst_rate: parseFloat(formData.gst_rate) || 18,
        wastage_percent: formData.wastage_percent === '' ? null : parseFloat(formData.wastage_percent),
        location: formData.location.trim(),
      };

      if (editingProduct) {
        await inventoryAPI.updateProduct(editingProduct.id, submissionData);
        toast.success('Product updated successfully');
      } else {
        await inventoryAPI.createProduct(submissionData);
        toast.success('Product created successfully');
      }

      setShowModal(false);
      resetForm();
      fetchProducts(pagination.currentPage);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to save product');
    }
  };

  const handleEdit = (product) => {
    setEditingProduct(product);
    setFormData({
      name: product.name,
      sku: product.sku,
      tally_name: product.tally_name || '',
      category: product.category || '',
      cost_price: product.cost_price,
      current_stock: product.current_stock,
      min_stock_level: product.min_stock_level,
      gst_rate: String(product.gst_rate || 18),
      wastage_percent: product.wastage_percent === null || product.wastage_percent === undefined ? '' : String(product.wastage_percent),
      location: product.location || '',
      unit: product.unit,
      description: product.description || '',
    });
    setShowModal(true);
  };

  const handleDelete = (product) => {
    setConfirmModal({
      isOpen: true,
      onConfirm: async () => {
        try {
          await inventoryAPI.deleteProduct(product.id);
          toast.success('Product deleted successfully');
          fetchProducts(pagination.currentPage);
          setConfirmModal({ isOpen: false, onConfirm: null, title: '', message: '' });
        } catch (error) {
          toast.error('Failed to delete product');
          setConfirmModal({ isOpen: false, onConfirm: null, title: '', message: '' });
        }
      },
      title: 'Delete Product',
      message: `Are you sure you want to delete "${product.name}"? This action cannot be undone.`,
      type: 'danger',
      showCancel: true,
      confirmText: 'Delete',
      cancelText: 'Cancel'
    });
  };

  const resetForm = () => {
    setEditingProduct(null);
    setFormData({
      name: '',
      sku: '',
      tally_name: '',
      category: '',
      cost_price: '',
      current_stock: '',
      min_stock_level: '10',
      gst_rate: '18',
      wastage_percent: '0',
      location: '',
      unit: 'pcs',
      description: '',
    });
  };

  const handleExportExcel = async () => {
    try {
      const blob = await inventoryAPI.exportProductsExcel(filterParams());

      // Create download link
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `products_export_${new Date().toISOString().split('T')[0]}.xlsx`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      toast.success('Products exported successfully');
    } catch (error) {
      toast.error('Failed to export products');
    }
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(amount);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Stocks</h1>
          <p className="text-gray-500">Manage your product catalog</p>
          <div className="flex items-center gap-4 mt-2 text-xs">
            <span className="flex items-center gap-1">
              <span className="w-3 h-3 rounded-full bg-red-300 border border-red-500"></span>
              <span className="text-gray-600">Restock Required</span>
            </span>
            <span className="flex items-center gap-1">
              <span className="w-3 h-3 rounded-full bg-yellow-300 border border-yellow-500"></span>
              <span className="text-gray-600">Restock Soon</span>
            </span>
            <span className="flex items-center gap-1">
              <span className="w-3 h-3 rounded-full bg-green-300 border border-green-500"></span>
              <span className="text-gray-600">Stock Healthy</span>
            </span>
          </div>
        </div>
        <div className="flex space-x-2">
          <button
            onClick={handleExportExcel}
            className="flex items-center space-x-2 bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 transition"
          >
            <FiDownload className="w-5 h-5" />
            <span>Export Products</span>
          </button>
          {user && user.role === 'owner' && (
          <button
            onClick={() => {
              setConfirmModal({
                isOpen: true,
                onConfirm: () => {
                  resetForm();
                  setShowModal(true);
                  setConfirmModal({ isOpen: false, onConfirm: null, title: '', message: '' });
                },
                title: 'Add New Product',
                message: 'Are you sure you want to add a new product? If it already exists, please edit the existing product to avoid duplicacy.',
                type: 'info',
                showCancel: true,
                confirmText: 'Create New',
                cancelText: 'Cancel'
              });
            }}
            className="flex items-center space-x-2 bg-black text-white px-4 py-2 rounded-lg hover:bg-black transition"
          >
            <FiPlus className="w-5 h-5" />
            <span>Add Product</span>
          </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl shadow-sm p-4">
        <div className="flex flex-col sm:flex-row sm:flex-wrap gap-4">
          <div className="flex-1 min-w-[16rem] relative">
            <FiSearch className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={changeSearch}
              placeholder="Search by name, SKU, or Tally name..."
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            />
          </div>
          <select
            value={selectedCategory}
            onChange={changeCategory}
            className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500"
          >
            <option value="">All Categories</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-2" title="Last inward/outward date">
            <FiCalendar className="w-4 h-4 text-gray-400 flex-shrink-0" />
            <span className="text-sm text-gray-500 whitespace-nowrap">Last Updated</span>
            <input
              type="date"
              value={updatedFrom}
              max={updatedTo || undefined}
              onChange={changeUpdatedFrom}
              className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500"
            />
            <span className="text-gray-400 text-xs font-medium">to</span>
            <input
              type="date"
              value={updatedTo}
              min={updatedFrom || undefined}
              onChange={changeUpdatedTo}
              className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500"
            />
            {(updatedFrom || updatedTo) && (
              <button
                onClick={clearDates}
                className="p-2 text-gray-400 hover:text-gray-900"
                title="Clear date filter"
              >
                <FiX className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Products Table */}
      <div className="bg-white rounded-xl shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center h-64">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
          </div>
        ) : products.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-gray-500">
            <FiPackage className="w-16 h-16 mb-4" />
            <p className="text-lg">No products found</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Product
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Product ID
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Category
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Location
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Cost Price
                  </th>
                  <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Stock
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Last Updated
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {products.map((product) => (
                  <tr key={product.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4">
                      <div className="flex items-center">
                        <div className="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center">
                          <FiPackage className="w-5 h-5 text-gray-400" />
                        </div>
                        <div className="ml-3">
                          <p className="font-medium text-gray-900">{product.name}</p>
                          {product.tally_name && (
                            <p className="text-sm text-gray-500">Tally: {product.tally_name}</p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500">{product.sku}</td>
                    <td className="px-6 py-4 text-sm text-gray-500">
                      {product.category_name || '-'}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500">
                      {product.location || '-'}
                    </td>
                    <td className="px-6 py-4 text-right text-sm font-medium text-gray-900">
                      {formatCurrency(product.cost_price)}
                    </td>
                    <td className="px-6 py-4 text-center">
                      <span
                        className={`px-2 py-1 rounded-full text-xs font-medium ${
                          product.current_stock < product.min_stock_level
                            ? 'bg-red-100 text-red-700'
                            : product.current_stock < product.min_stock_level * 1.5
                            ? 'bg-yellow-100 text-yellow-700'
                            : 'bg-green-100 text-green-700'
                        }`}
                      >
                        <span className="whitespace-nowrap">{product.current_stock} {product.unit}</span>
                      </span>
                    </td>
                    <td
                      className="px-6 py-4 text-sm text-gray-500 whitespace-nowrap"
                      title={product.last_movement_at ? format(new Date(product.last_movement_at), 'dd MMM yyyy, hh:mm a') : 'No inward/outward yet'}
                    >
                      {product.last_movement_at ? format(new Date(product.last_movement_at), 'dd MMM yyyy') : '-'}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end space-x-2">
                        {user && (user.role === 'owner' || user.role === 'manager') && (
                          <button
                            onClick={() => setHistoryProduct(product)}
                            className="p-2 text-gray-500 hover:text-black hover:bg-gray-100 rounded-lg"
                            title="Stock history"
                          >
                            <FiClock className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          onClick={() => handleEdit(product)}
                          className="p-2 text-gray-500 hover:text-black hover:bg-black-50 rounded-lg"
                        >
                          <FiEdit2 className="w-4 h-4" />
                        </button>
                        {user && user.role === 'owner' && (
                          <button
                            onClick={() => handleDelete(product)}
                            className="p-2 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-lg"
                          >
                            <FiTrash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pagination */}
      {pagination.totalPages > 1 && (
        <div className="bg-white rounded-xl shadow-sm p-4">
          <div className="flex items-center justify-between">
            <div className="text-sm text-gray-600">
              Showing {Math.max(0, ((pagination.currentPage - 1) * 20) + 1)} to {Math.min(pagination.currentPage * 20, pagination.count)} of {pagination.count} products
            </div>
            <div className="flex items-center space-x-2">
              <button
                onClick={() => setPagination(prev => ({ ...prev, currentPage: Math.max(1, prev.currentPage - 1) }))}
                disabled={!pagination.previous || pagination.currentPage <= 1}
                className="px-3 py-1 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Previous
              </button>
              <span className="px-3 py-1 bg-gray-100 rounded-lg">
                Page {pagination.currentPage} of {pagination.totalPages}
              </span>
              <button
                onClick={() => setPagination(prev => ({ ...prev, currentPage: Math.min(prev.totalPages, prev.currentPage + 1) }))}
                disabled={!pagination.next || pagination.currentPage >= pagination.totalPages}
                className="px-3 py-1 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Product Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-hidden">
            <div className="p-4 border-b flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold">
                  {editingProduct ? 'Edit Product' : 'Add Product'}
                </h3>

                {editingProduct && (
                  <span className="text-sm text-gray-500">
                    Some fields are disabled to ensure integrity over past transactions
                  </span>
                )}
              </div>

              <button
                onClick={() => setShowModal(false)}
                className="p-2 hover:bg-gray-100 rounded-lg"
              >
                <FiX className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 overflow-y-auto max-h-[calc(90vh-8rem)]">
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Product Name *
                  </label>
                  <input
                    type="text"
                    disabled={editingProduct !== null}
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className={`w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 ${editingProduct ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">ProductID</label>
                  <input
                    type="text"
                    disabled={editingProduct !== null}
                    value={formData.sku}
                    onChange={(e) => setFormData({ ...formData, sku: e.target.value })}
                    className={`w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 ${editingProduct ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                    placeholder="Auto-generated if empty"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Tally Product Name</label>
                  <input
                    type="text"
                    value={formData.tally_name}
                    onChange={(e) => setFormData({ ...formData, tally_name: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500"
                    placeholder="Optional"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Category *</label>
                  <select
                    required
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500"
                  >
                    <option value="">Select Category</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Unit*</label>
                  <select
                    disabled={editingProduct !== null && !canAdjust}
                    required
                    value={formData.unit}
                    onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                    className={`w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 ${editingProduct && !canAdjust ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                  >
                    <option value="pcs">Pieces</option>
                    <option value="kg">Kilograms</option>
                    <option value="g">Grams</option>
                    <option value="l">Liters</option>
                    <option value="ml">Milliliters</option>
                    <option value="box">Box</option>
                    <option value="pack">Pack</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Cost Price *
                  </label>
                  <input
                    type="number"
                    disabled={editingProduct !== null && !isOwner}
                    value={formData.cost_price}
                    onChange={(e) => setFormData({ ...formData, cost_price: e.target.value })}
                    className={`w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 ${editingProduct && !isOwner ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                    required
                    min="0"
                    step="0.01"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Current Stock *
                  </label>

                  <input
                    type="number"
                    disabled={editingProduct !== null && !isOwner}
                    value={formData.current_stock}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        current_stock: e.target.value
                      })
                    }
                    className={`w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 ${editingProduct && !isOwner ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                    required
                    min="0"
                    step="0.01"
                  />

                  {editingProduct && !isOwner && (
                    <p className="mt-1 text-xs text-gray-500">
                      Stock changes only through inwards and outwards.
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Min Stock Level *
                  </label>
                  <input
                    type="number"
                    required
                    value={formData.min_stock_level}
                    onChange={(e) => setFormData({ ...formData, min_stock_level: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500"
                    min="0"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    GST Rate (%) *
                  </label>
                  <input
                    required
                    type="number"
                    disabled={editingProduct !== null && !canAdjust}
                    value={formData.gst_rate}
                    onChange={(e) => setFormData({ ...formData, gst_rate: e.target.value })}
                    className={`w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 ${editingProduct && !canAdjust ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                    min="0"
                    max="28"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Wastage %
                  </label>
                  <input
                    type="number"
                    value={formData.wastage_percent}
                    onChange={(e) => setFormData({ ...formData, wastage_percent: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500"
                    placeholder="Not set"
                    title="Added on top of cost price when issuing to departments"
                    min="0"
                    max="100"
                    step="0.01"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Location
                  </label>
                  <input
                    type="text"
                    value={formData.location}
                    onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500"
                    placeholder="e.g. Rack A-3 / Shelf 2"
                    title="Used to locate the item when issuing to departments"
                    maxLength={100}
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Description
                  </label>
                  <textarea
                    value={formData.description}
                    placeholder="Optional"
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500"
                    rows={3}
                  />
                </div>
              </div>
              <div className="mt-6 flex justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-black text-white rounded-lg hover:bg-black"
                >
                  {editingProduct ? 'Update' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {historyProduct && <ProductHistoryModal product={historyProduct} onClose={() => setHistoryProduct(null)} />}

      <ConfirmModal
        isOpen={confirmModal.isOpen}
        onClose={() => {
          setConfirmModal({ isOpen: false, onConfirm: null, title: '', message: '' });
        }}
        onConfirm={confirmModal.onConfirm}
        title={confirmModal.title}
        message={confirmModal.message}
        type={confirmModal.type || 'warning'}
        showCancel={confirmModal.showCancel !== false}
        confirmText={confirmModal.confirmText || 'Confirm'}
        cancelText={confirmModal.cancelText || 'Cancel'}
      />
    </div>
  );
};

export default Products;
