import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { Product } from '../types';
import { CsvImportModal } from '../components/CsvImportModal';
import {
  Package,
  Plus,
  Search,
  Edit2,
  Trash2,
  AlertCircle,
  Eye,
  EyeOff,
  TrendingDown,
  TrendingUp,
  Upload,
  Download,
  Barcode,
  Check,
  X,
  Layers,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  FolderCog,
} from 'lucide-react';

export const ProductMasterPage: React.FC = () => {
  const { store } = useAuth();
  const currency = store?.currency || 'ETB';

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [stockFilter, setStockFilter] = useState<'ALL' | 'LOW' | 'OUT' | 'INACTIVE'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showCostPrice, setShowCostPrice] = useState<boolean>(true);
  const [isLoading, setIsLoading] = useState(true);

  // Modal States
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isCsvImportOpen, setIsCsvImportOpen] = useState(false);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [editingCategoryName, setEditingCategoryName] = useState<string | null>(null);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [isRenamingCategory, setIsRenamingCategory] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [adjustingProduct, setAdjustingProduct] = useState<Product | null>(null);

  // Inline edit state: { productId, field: 'price' | 'threshold', value: string }
  const [inlineEdit, setInlineEdit] = useState<{ id: string; field: 'price' | 'threshold'; value: string } | null>(null);
  const [isSavingInline, setIsSavingInline] = useState(false);

  // Create Form State
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [category, setCategory] = useState('Groceries');
  const [sellingPrice, setSellingPrice] = useState('');
  const [currentCostPrice, setCurrentCostPrice] = useState('');
  const [initialStock, setInitialStock] = useState('10');
  const [lowStockThreshold, setLowStockThreshold] = useState('5');
  const [formError, setFormError] = useState<string | null>(null);

  // Edit Form State
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editCost, setEditCost] = useState('');
  const [editLowThreshold, setEditLowThreshold] = useState('');
  const [editIsActive, setEditIsActive] = useState(true);

  // Adjust Stock Form State
  const [adjustDelta, setAdjustDelta] = useState('10');
  const [adjustType, setAdjustType] = useState<'PURCHASE' | 'DAMAGE' | 'RETURN' | 'ADJUSTMENT'>('PURCHASE');
  const [adjustUnitCost, setAdjustUnitCost] = useState('');
  const [adjustNotes, setAdjustNotes] = useState('');

  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 3200);
  };

  const loadProducts = async () => {
    setIsLoading(true);
    try {
      const data = await api.getProducts({ activeOnly: false });
      setProducts(data);
      const unique = Array.from(new Set(data.map((p) => p.category))) as string[];
      setCategories(['All', ...unique]);
    } catch (err: any) {
      showToast('error', err.message || 'Failed to load products');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadProducts();
  }, []);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    try {
      await api.createProduct({
        name,
        sku,
        barcode,
        category,
        sellingPrice: parseFloat(sellingPrice),
        currentCostPrice: parseFloat(currentCostPrice) || 0,
        initialStock: parseInt(initialStock, 10) || 0,
        lowStockThreshold: parseInt(lowStockThreshold, 10) || 5,
      });
      setIsCreateOpen(false);
      resetForm();
      showToast('success', `Product "${name}" created successfully!`);
      loadProducts();
    } catch (err: any) {
      setFormError(err.message || 'Failed to create product');
    }
  };

  const handleOpenEdit = (prod: Product) => {
    setEditingProduct(prod);
    setEditName(prod.name);
    setEditCategory(prod.category);
    setEditPrice(prod.sellingPrice.toString());
    setEditCost(prod.currentCostPrice ? prod.currentCostPrice.toString() : '');
    setEditLowThreshold(prod.lowStockThreshold.toString());
    setEditIsActive(prod.isActive);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    try {
      await api.updateProduct(editingProduct.id, {
        name: editName,
        category: editCategory,
        sellingPrice: parseFloat(editPrice),
        currentCostPrice: editCost ? parseFloat(editCost) : undefined,
        lowStockThreshold: parseInt(editLowThreshold, 10) || 5,
        isActive: editIsActive,
      });
      setEditingProduct(null);
      showToast('success', `Product "${editName}" updated!`);
      loadProducts();
    } catch (err: any) {
      alert(err.message || 'Failed to update product');
    }
  };

  const handleSaveInline = async () => {
    if (!inlineEdit) return;
    const num = parseFloat(inlineEdit.value);
    if (isNaN(num) || num < 0) {
      setInlineEdit(null);
      return;
    }

    setIsSavingInline(true);
    try {
      const updateData: any = {};
      if (inlineEdit.field === 'price') {
        updateData.sellingPrice = num;
      } else {
        updateData.lowStockThreshold = Math.max(1, Math.round(num));
      }

      await api.updateProduct(inlineEdit.id, updateData);
      setProducts((prev) =>
        prev.map((p) => (p.id === inlineEdit.id ? { ...p, ...updateData } : p))
      );
      showToast('success', 'Updated inline.');
    } catch (err: any) {
      showToast('error', err.message || 'Inline update failed');
    } finally {
      setIsSavingInline(false);
      setInlineEdit(null);
    }
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustingProduct) return;
    try {
      const delta = parseInt(adjustDelta, 10);
      const signedDelta = adjustType === 'DAMAGE' ? -Math.abs(delta) : delta;

      await api.adjustStock(adjustingProduct.id, {
        quantityDelta: signedDelta,
        movementType: adjustType,
        unitCost: adjustUnitCost ? parseFloat(adjustUnitCost) : undefined,
        notes: adjustNotes || `Stock adjusted via ${adjustType}`,
      });
      setAdjustingProduct(null);
      showToast('success', `Stock adjusted for "${adjustingProduct.name}".`);
      loadProducts();
    } catch (err: any) {
      alert(err.message || 'Adjustment failed');
    }
  };

  const handleDeleteProduct = async (id: string) => {
    if (!confirm('Are you sure you want to deactivate this product?')) return;
    try {
      await api.deleteProduct(id);
      showToast('success', 'Product deactivated.');
      loadProducts();
    } catch (err: any) {
      alert(err.message || 'Deactivation failed');
    }
  };

  const handleExportCatalog = () => {
    if (products.length === 0) return;
    const headers = [
      'Name',
      'SKU',
      'Barcode',
      'Category',
      `Selling Price (${currency})`,
      `Cost Price (${currency})`,
      'Current Stock',
      'Low Stock Threshold',
      'Status',
    ];
    const rows = products.map((p) => [
      `"${p.name.replace(/"/g, '""')}"`,
      p.sku,
      p.barcode,
      p.category,
      p.sellingPrice.toFixed(2),
      p.currentCostPrice ? p.currentCostPrice.toFixed(2) : '0.00',
      p.currentStock,
      p.lowStockThreshold,
      p.isActive ? 'Active' : 'Inactive',
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `${store?.slug || 'catalog'}_inventory_export.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const resetForm = () => {
    setName('');
    setSku('');
    setBarcode('');
    setCategory('Groceries');
    setSellingPrice('');
    setCurrentCostPrice('');
    setInitialStock('10');
    setLowStockThreshold('5');
    setFormError(null);
  };

  const handleRenameCategory = async (fromCategory: string, toCategory: string) => {
    const trimmed = toCategory.trim();
    if (!trimmed || trimmed === fromCategory) {
      setEditingCategoryName(null);
      return;
    }
    setIsRenamingCategory(true);
    try {
      await api.renameCategory(fromCategory, trimmed);
      showToast('success', `Category "${fromCategory}" moved to "${trimmed}".`);
      setEditingCategoryName(null);
      if (selectedCategory === fromCategory) setSelectedCategory(trimmed);
      loadProducts();
    } catch (err: any) {
      showToast('error', err.message || 'Category update failed');
    } finally {
      setIsRenamingCategory(false);
    }
  };

  const filtered = products.filter((p) => {
    const matchesCat = selectedCategory === 'All' || p.category === selectedCategory;
    const matchesStock =
      stockFilter === 'ALL'
        ? true
        : stockFilter === 'LOW'
        ? p.isActive && p.currentStock > 0 && p.currentStock <= p.lowStockThreshold
        : stockFilter === 'OUT'
        ? p.isActive && p.currentStock <= 0
        : !p.isActive;
    const matchesSearch =
      searchQuery.trim() === '' ||
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.barcode.includes(searchQuery);
    return matchesCat && matchesStock && matchesSearch;
  });

  const categoryCounts = categories
    .filter((c) => c !== 'All')
    .map((c) => ({
      name: c,
      count: products.filter((p) => p.category === c).length,
    }));

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 animate-in fade-in duration-150">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-16 right-5 z-50 p-4 rounded-xl shadow-xl border text-xs font-semibold flex items-center space-x-2 backdrop-blur-md animate-in slide-in-from-top-3 ${
            toast.type === 'success'
              ? 'bg-emerald-950/90 text-emerald-200 border-emerald-700'
              : 'bg-rose-950/90 text-rose-200 border-rose-700'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-rose-400" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-emerald-400">
            <Package className="w-6 h-6" />
            <h1 className="text-2xl font-black text-white tracking-tight">Product Master & Stock Ledger</h1>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Manage your store catalog, set confidential cost prices, and track live stock quantities for {store?.name}.
          </p>
        </div>

        <div className="flex items-center space-x-2 flex-wrap gap-y-2">
          {/* Export Catalog */}
          <button
            onClick={handleExportCatalog}
            title="Export catalog as CSV"
            className="flex items-center space-x-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 rounded-xl border border-slate-700 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">Export CSV</span>
          </button>

          {/* Manage Categories */}
          <button
            onClick={() => {
              setEditingCategoryName(null);
              setIsCategoryModalOpen(true);
            }}
            className="flex items-center space-x-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 rounded-xl border border-slate-700 transition-colors"
          >
            <FolderCog className="w-3.5 h-3.5 text-emerald-400" />
            <span>Categories</span>
          </button>

          {/* Bulk CSV Import */}
          <button
            onClick={() => setIsCsvImportOpen(true)}
            className="flex items-center space-x-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 rounded-xl border border-slate-700 transition-colors"
          >
            <Upload className="w-3.5 h-3.5 text-emerald-400" />
            <span>Bulk CSV Import</span>
          </button>

          {/* Cost Price Toggle */}
          <button
            onClick={() => setShowCostPrice(!showCostPrice)}
            className="flex items-center space-x-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 rounded-xl border border-slate-700 transition-colors"
          >
            {showCostPrice ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5 text-blue-400" />}
            <span className="hidden sm:inline">{showCostPrice ? 'Hide Cost' : 'Show Cost'}</span>
          </button>

          {/* Create Button */}
          <button
            onClick={() => {
              resetForm();
              setIsCreateOpen(true);
            }}
            className="flex items-center space-x-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white rounded-xl shadow-md transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Add Product</span>
          </button>
        </div>
      </div>

      {/* Filters & Search Bar */}
      <div className="bg-slate-900 p-3.5 rounded-2xl border border-slate-800 space-y-3">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search products, SKU, barcode..."
              className="w-full bg-slate-800 border border-slate-700 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500 placeholder-slate-500"
            />
          </div>

          <div className="flex items-center space-x-1.5 bg-slate-950 border border-slate-800 rounded-xl p-1 text-xs">
            {[
              { id: 'ALL', label: 'All Stock' },
              { id: 'LOW', label: 'Low Stock' },
              { id: 'OUT', label: 'Out of Stock' },
              { id: 'INACTIVE', label: 'Inactive' },
            ].map((sf) => (
              <button
                key={sf.id}
                onClick={() => setStockFilter(sf.id as any)}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-colors ${
                  stockFilter === sf.id
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {sf.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center space-x-2 overflow-x-auto w-full no-scrollbar">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors flex items-center space-x-1 ${
                selectedCategory === cat
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              {cat === 'All' && <Layers className="w-3 h-3 mr-1" />}
              <span>{cat}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Catalog Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-800/80 text-slate-400 font-semibold border-b border-slate-700">
              <tr>
                <th className="py-3 px-4">PRODUCT / SKU</th>
                <th className="py-3 px-4">CATEGORY</th>
                <th className="py-3 px-4">BARCODE</th>
                <th className="py-3 px-4 text-right">SELLING PRICE (CLICK TO EDIT)</th>
                {showCostPrice && <th className="py-3 px-4 text-right text-blue-400">COST PRICE</th>}
                <th className="py-3 px-4 text-center">STOCK (THRESHOLD)</th>
                <th className="py-3 px-4 text-right">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto text-emerald-400 mb-2" />
                    <span>Loading store product catalog...</span>
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    No products found matching "{searchQuery}".
                  </td>
                </tr>
              ) : (
                filtered.map((prod) => {
                  const isOutOfStock = prod.currentStock <= 0;
                  const isLowStock = prod.currentStock > 0 && prod.currentStock <= prod.lowStockThreshold;

                  return (
                    <tr
                      key={prod.id}
                      className={`hover:bg-slate-800/40 transition-colors ${
                        !prod.isActive ? 'opacity-40 bg-slate-950/40' : ''
                      }`}
                    >
                      <td className="py-3 px-4">
                        <div className="font-semibold text-white text-xs">{prod.name}</div>
                        <div className="text-[11px] font-mono text-slate-400">{prod.sku}</div>
                      </td>

                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-medium text-[11px]">
                          {prod.category}
                        </span>
                      </td>

                      <td className="py-3 px-4 font-mono text-slate-400">
                        <span className="flex items-center space-x-1">
                          <Barcode className="w-3.5 h-3.5 text-slate-500" />
                          <span>{prod.barcode}</span>
                        </span>
                      </td>

                      {/* Inline editable selling price */}
                      <td className="py-3 px-4 text-right font-mono font-bold text-emerald-400">
                        {inlineEdit?.id === prod.id && inlineEdit.field === 'price' ? (
                          <div className="flex items-center justify-end space-x-1">
                            <input
                              type="number"
                              step="any"
                              autoFocus
                              value={inlineEdit.value}
                              onChange={(e) => setInlineEdit({ ...inlineEdit, value: e.target.value })}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveInline();
                                if (e.key === 'Escape') setInlineEdit(null);
                              }}
                              className="w-20 bg-slate-950 border border-emerald-500 rounded px-1.5 py-0.5 text-xs text-right font-mono text-white focus:outline-none"
                            />
                            <button
                              onClick={handleSaveInline}
                              disabled={isSavingInline}
                              className="p-1 bg-emerald-600 text-white rounded hover:bg-emerald-500"
                            >
                              <Check className="w-3 h-3" />
                            </button>
                            <button
                              onClick={() => setInlineEdit(null)}
                              className="p-1 bg-slate-700 text-slate-300 rounded hover:bg-slate-600"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ) : (
                          <span
                            onClick={() =>
                              setInlineEdit({ id: prod.id, field: 'price', value: prod.sellingPrice.toString() })
                            }
                            title="Click to quickly edit price"
                            className="cursor-pointer hover:bg-slate-800 px-1.5 py-0.5 rounded hover:underline decoration-dashed"
                          >
                            {prod.sellingPrice.toFixed(2)} {currency}
                          </span>
                        )}
                      </td>

                      {/* Confidential Cost Price */}
                      {showCostPrice && (
                        <td className="py-3 px-4 text-right font-mono text-blue-400">
                          {prod.currentCostPrice ? `${prod.currentCostPrice.toFixed(2)} ${currency}` : '—'}
                        </td>
                      )}

                      {/* Current Stock with inline threshold edit */}
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center space-x-2 font-mono">
                          <span
                            className={`px-2 py-0.5 rounded-full font-bold text-[11px] ${
                              isOutOfStock
                                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                : isLowStock
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                : 'bg-slate-800 text-slate-200'
                            }`}
                          >
                            {prod.currentStock} in stock
                          </span>

                          {inlineEdit?.id === prod.id && inlineEdit.field === 'threshold' ? (
                            <div className="flex items-center space-x-1">
                              <input
                                type="number"
                                min="1"
                                autoFocus
                                value={inlineEdit.value}
                                onChange={(e) => setInlineEdit({ ...inlineEdit, value: e.target.value })}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') handleSaveInline();
                                  if (e.key === 'Escape') setInlineEdit(null);
                                }}
                                className="w-14 bg-slate-950 border border-emerald-500 rounded px-1 py-0.5 text-[11px] text-center font-mono text-white focus:outline-none"
                              />
                              <button
                                onClick={handleSaveInline}
                                disabled={isSavingInline}
                                className="p-0.5 bg-emerald-600 text-white rounded"
                              >
                                <Check className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() =>
                                setInlineEdit({
                                  id: prod.id,
                                  field: 'threshold',
                                  value: prod.lowStockThreshold.toString(),
                                })
                              }
                              title="Click to edit low-stock threshold"
                              className="text-[10px] text-slate-400 hover:text-emerald-400 hover:underline decoration-dashed"
                            >
                              (min {prod.lowStockThreshold})
                            </button>
                          )}
                        </div>
                      </td>

                      {/* Action buttons */}
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end space-x-1.5">
                          {/* Adjust stock button */}
                          <button
                            onClick={() => {
                              setAdjustingProduct(prod);
                              setAdjustDelta('10');
                              setAdjustType('PURCHASE');
                              setAdjustUnitCost(prod.currentCostPrice ? prod.currentCostPrice.toString() : '');
                              setAdjustNotes('');
                            }}
                            title="Adjust inventory ledger"
                            className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold transition-colors flex items-center space-x-1"
                          >
                            <TrendingUp className="w-3 h-3 text-emerald-400" />
                            <span>Adjust</span>
                          </button>

                          {/* Full Edit button */}
                          <button
                            onClick={() => handleOpenEdit(prod)}
                            title="Edit product"
                            className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-lg transition-colors"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>

                          {/* Delete button */}
                          <button
                            onClick={() => handleDeleteProduct(prod.id)}
                            title="Deactivate product"
                            className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-rose-400 rounded-lg transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* CSV Bulk Import Modal */}
      <CsvImportModal
        isOpen={isCsvImportOpen}
        onClose={() => setIsCsvImportOpen(false)}
        onSuccess={() => {
          showToast('success', 'Bulk import completed.');
          loadProducts();
        }}
      />

      {/* Category Manager Modal */}
      {isCategoryModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl w-full max-w-lg p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center space-x-2">
                <FolderCog className="w-5 h-5 text-emerald-400" />
                <h3 className="font-bold text-base text-white">Category Manager</h3>
              </div>
              <button
                onClick={() => setIsCategoryModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-400">
              Rename a category across all matching products or merge it into General.
            </p>

            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {categoryCounts.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">No categories found yet.</p>
              ) : (
                categoryCounts.map((cat) => (
                  <div
                    key={cat.name}
                    className="p-3 bg-slate-950 rounded-xl border border-slate-800 flex items-center justify-between gap-2"
                  >
                    {editingCategoryName === cat.name ? (
                      <div className="flex items-center space-x-2 flex-1">
                        <input
                          type="text"
                          autoFocus
                          value={newCategoryName}
                          onChange={(e) => setNewCategoryName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleRenameCategory(cat.name, newCategoryName);
                            if (e.key === 'Escape') setEditingCategoryName(null);
                          }}
                          className="flex-1 bg-slate-900 border border-emerald-500 rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none"
                        />
                        <button
                          disabled={isRenamingCategory}
                          onClick={() => handleRenameCategory(cat.name, newCategoryName)}
                          className="px-2.5 py-1 bg-emerald-600 text-white rounded-lg text-xs font-bold"
                        >
                          Save
                        </button>
                        <button
                          onClick={() => setEditingCategoryName(null)}
                          className="px-2 py-1 bg-slate-800 text-slate-300 rounded-lg text-xs"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <>
                        <div>
                          <span className="font-semibold text-xs text-white">{cat.name}</span>
                          <span className="ml-2 text-[11px] font-mono text-slate-400">
                            ({cat.count} products)
                          </span>
                        </div>
                        <div className="flex items-center space-x-1.5">
                          <button
                            onClick={() => {
                              setEditingCategoryName(cat.name);
                              setNewCategoryName(cat.name);
                            }}
                            className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold"
                          >
                            Rename
                          </button>
                          {cat.name !== 'General' && (
                            <button
                              disabled={isRenamingCategory}
                              onClick={() => handleRenameCategory(cat.name, 'General')}
                              title="Move all items to General"
                              className="px-2.5 py-1 bg-rose-950/60 hover:bg-rose-900 border border-rose-800/70 text-rose-300 rounded-lg text-xs font-semibold"
                            >
                              Move to General
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create Product Modal */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl w-full max-w-lg p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="font-bold text-base text-white">Add New Store Product</h3>
              <button onClick={() => setIsCreateOpen(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3 bg-rose-950/80 border border-rose-800 rounded-xl text-rose-300 text-xs">
                {formError}
              </div>
            )}

            <form onSubmit={handleCreateSubmit} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Product Name *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Coca-Cola 500ml"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">SKU (Stock Unit) *</label>
                  <input
                    type="text"
                    required
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    placeholder="e.g. BEV-COKE-500"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Barcode *</label>
                  <input
                    type="text"
                    required
                    value={barcode}
                    onChange={(e) => setBarcode(e.target.value)}
                    placeholder="e.g. 890103000001"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Category</label>
                  <input
                    type="text"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="e.g. Groceries, Dairy"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Selling Price ({currency}) *</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={sellingPrice}
                    onChange={(e) => setSellingPrice(e.target.value)}
                    placeholder="e.g. 35.00"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-blue-400 mb-1">Cost Price ({currency})</label>
                  <input
                    type="number"
                    step="any"
                    value={currentCostPrice}
                    onChange={(e) => setCurrentCostPrice(e.target.value)}
                    placeholder="Confidential cost"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Initial Stock Intake</label>
                  <input
                    type="number"
                    value={initialStock}
                    onChange={(e) => setInitialStock(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Low-Stock Alert Threshold</label>
                  <input
                    type="number"
                    value={lowStockThreshold}
                    onChange={(e) => setLowStockThreshold(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl shadow-md transition-colors"
                >
                  Create Product
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Product Modal */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl w-full max-w-lg p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="font-bold text-base text-white">Edit: {editingProduct.name}</h3>
              <button onClick={() => setEditingProduct(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Product Name *</label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Category</label>
                  <input
                    type="text"
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Selling Price ({currency}) *</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={editPrice}
                    onChange={(e) => setEditPrice(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-blue-400 mb-1">Cost Price ({currency})</label>
                  <input
                    type="number"
                    step="any"
                    value={editCost}
                    onChange={(e) => setEditCost(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Low-Stock Threshold</label>
                  <input
                    type="number"
                    value={editLowThreshold}
                    onChange={(e) => setEditLowThreshold(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="col-span-2 pt-1 flex items-center space-x-2">
                  <input
                    type="checkbox"
                    id="isActiveToggle"
                    checked={editIsActive}
                    onChange={(e) => setEditIsActive(e.target.checked)}
                    className="w-4 h-4 text-emerald-600 rounded bg-slate-950 border-slate-700"
                  />
                  <label htmlFor="isActiveToggle" className="text-xs font-medium text-slate-300">
                    Product Active (Available for sale at POS counter)
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl shadow-md transition-colors"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Adjust Stock Modal */}
      {adjustingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl w-full max-w-md p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="font-bold text-base text-white">Stock Adjustment</h3>
                <p className="text-xs text-slate-400">
                  {adjustingProduct.name} • Current:{' '}
                  <span className="font-mono font-bold text-white">{adjustingProduct.currentStock} units</span>
                </p>
              </div>
              <button onClick={() => setAdjustingProduct(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAdjustSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Movement Type</label>
                <select
                  value={adjustType}
                  onChange={(e) => setAdjustType(e.target.value as any)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                >
                  <option value="PURCHASE">PURCHASE (Restock from Supplier)</option>
                  <option value="DAMAGE">DAMAGE / SHRINKAGE (Write-Off)</option>
                  <option value="RETURN">CUSTOMER RETURN</option>
                  <option value="ADJUSTMENT">AUDIT ADJUSTMENT</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Quantity Delta ({adjustType === 'DAMAGE' ? 'Deducted' : 'Added'}) *
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={adjustDelta}
                  onChange={(e) => setAdjustDelta(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              {adjustType === 'PURCHASE' && (
                <div>
                  <label className="block text-xs font-semibold text-blue-400 mb-1">
                    New Supplier Unit Cost ({currency})
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={adjustUnitCost}
                    onChange={(e) => setAdjustUnitCost(e.target.value)}
                    placeholder={`Current: ${adjustingProduct.currentCostPrice || 0}`}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Notes / Invoice #</label>
                <input
                  type="text"
                  value={adjustNotes}
                  onChange={(e) => setAdjustNotes(e.target.value)}
                  placeholder="e.g. Supplier Invoice #8192"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setAdjustingProduct(null)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl shadow-md transition-colors"
                >
                  Apply Stock Movement
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
