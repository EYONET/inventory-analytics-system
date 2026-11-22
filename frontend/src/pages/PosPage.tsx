import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { api } from '../services/api';
import { Product, PaymentItem, SalesOrder } from '../types';
import { useBarcodeScanner, playScanBeep } from '../hooks/useBarcodeScanner';
import { CameraScannerModal } from '../components/CameraScannerModal';
import { SplitPaymentModal } from '../components/SplitPaymentModal';
import { ThermalReceiptModal } from '../components/ThermalReceiptModal';
import {
  Search,
  Camera,
  Trash2,
  Plus,
  Minus,
  CheckCircle2,
  ShoppingBag,
  Loader2,
  AlertTriangle,
  Info,
  X,
  Barcode,
  Layers,
} from 'lucide-react';

interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'warning' | 'info';
  message: string;
}

export const PosPage: React.FC = () => {
  const { store } = useAuth();
  const {
    items,
    orderDiscount,
    addItem,
    updateQuantity,
    removeItem,
    clearCart,
    subtotal,
    discountTotal,
    grandTotal,
    itemCount,
  } = useCart();

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<string[]>(['All']);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isLoadingCatalog, setIsLoadingCatalog] = useState(true);
  const [isSearching, setIsSearching] = useState(false);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isPaymentOpen, setIsPaymentOpen] = useState(false);
  const [isProcessingOrder, setIsProcessingOrder] = useState(false);
  const [completedOrder, setCompletedOrder] = useState<SalesOrder | null>(null);
  const [isReceiptOpen, setIsReceiptOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchTimeoutRef = useRef<any>(null);
  const currency = store?.currency || 'ETB';

  // Floating Toast dispatcher
  const showToast = useCallback((type: 'success' | 'error' | 'warning' | 'info', message: string) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  // Fetch products from server (supports filtering & search)
  const fetchProducts = useCallback(
    async (query = '', category = 'All', isInitial = false) => {
      try {
        if (isInitial) setIsLoadingCatalog(true);
        else setIsSearching(true);

        const params: { search?: string; category?: string; activeOnly: boolean } = {
          activeOnly: true,
        };
        if (query.trim()) params.search = query.trim();
        if (category && category !== 'All') params.category = category;

        const data = await api.getProducts(params);
        setProducts(data);

        // Update category list if initial or broad query
        if (isInitial || (!query.trim() && category === 'All')) {
          const uniqueCats = Array.from(new Set(data.map((p) => p.category))) as string[];
          setCategories(['All', ...uniqueCats]);
        }
      } catch (err: any) {
        showToast('error', err.message || 'Failed to load products from server');
      } finally {
        setIsLoadingCatalog(false);
        setIsSearching(false);
      }
    },
    [showToast]
  );

  // Initial load
  useEffect(() => {
    fetchProducts('', 'All', true);
  }, [fetchProducts]);

  // Debounced server search when search query or category changes
  useEffect(() => {
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);

    searchTimeoutRef.current = setTimeout(() => {
      fetchProducts(searchQuery, selectedCategory, false);
    }, 280);

    return () => {
      if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    };
  }, [searchQuery, selectedCategory, fetchProducts]);

  // Handle Barcode Lookups (from Hardware Wedge or Camera)
  const handleBarcodeScan = async (scannedCode: string) => {
    try {
      showToast('info', `Looking up barcode: ${scannedCode}...`);
      const product = await api.getProductByBarcode(scannedCode);

      if (!product) {
        playScanBeep('error');
        showToast('error', `No product found for barcode "${scannedCode}"`);
        return;
      }

      if (product.currentStock <= 0) {
        playScanBeep('error');
        showToast('warning', `"${product.name}" is out of stock!`);
        return;
      }

      const result = addItem(product, 1);
      if (result.success) {
        playScanBeep('success');
        showToast('success', `Added "${product.name}" (Qty: ${result.newQuantity})`);
      } else {
        playScanBeep('error');
        showToast('warning', result.reason || 'Cannot add more to cart');
      }
    } catch (err: any) {
      playScanBeep('error');
      showToast('error', `Barcode not registered: ${scannedCode}`);
    }
  };

  // Hardware Scanner Listener (Active when no modal is blocking)
  useBarcodeScanner({
    onScan: handleBarcodeScan,
    enabled: !isPaymentOpen && !isCameraOpen && !isReceiptOpen,
  });

  // Global POS Keyboard Shortcuts (F2: search, Space: checkout, Esc: clear/close)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      } else if (e.code === 'Space' && (e.target as HTMLElement).tagName !== 'INPUT' && items.length > 0) {
        e.preventDefault();
        setIsPaymentOpen(true);
      } else if (e.key === 'Escape') {
        if (isPaymentOpen) setIsPaymentOpen(false);
        if (isCameraOpen) setIsCameraOpen(false);
        if (isReceiptOpen) setIsReceiptOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [items.length, isPaymentOpen, isCameraOpen, isReceiptOpen]);

  // Checkout submission to backend
  const handleCheckoutConfirm = async (payments: PaymentItem[]) => {
    setIsProcessingOrder(true);
    try {
      const orderPayload = {
        items: items.map((i) => ({
          productId: i.product.id,
          quantity: i.quantity,
          lineDiscount: i.lineDiscount,
        })),
        discountAmount: orderDiscount,
        taxAmount: 0,
        payments: payments.map((p) => ({
          paymentMethod: p.paymentMethod,
          amount: p.amount,
          tendered: p.tendered,
          changeGiven: p.changeGiven,
          referenceCode: p.referenceCode,
        })),
      };

      const completed = await api.checkout(orderPayload);
      setCompletedOrder(completed);
      clearCart();
      setIsPaymentOpen(false);
      setIsReceiptOpen(true);
      showToast('success', `Order #${completed.receiptNumber} successfully created!`);

      // Refresh stock counts in catalog
      fetchProducts(searchQuery, selectedCategory, false);
    } catch (err: any) {
      // Re-throw so SplitPaymentModal can display the error banner
      throw err;
    } finally {
      setIsProcessingOrder(false);
    }
  };

  return (
    <div className="h-[calc(100vh-4rem)] flex flex-col lg:flex-row overflow-hidden bg-slate-950 relative">
      {/* Toast Notification Container */}
      <div className="fixed top-16 right-5 z-50 flex flex-col space-y-2 pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-center space-x-2.5 px-4 py-3 rounded-xl shadow-xl text-xs font-semibold backdrop-blur-md border animate-in slide-in-from-top-3 duration-200 ${
              toast.type === 'success'
                ? 'bg-emerald-950/90 text-emerald-200 border-emerald-700/60'
                : toast.type === 'error'
                ? 'bg-rose-950/90 text-rose-200 border-rose-700/60'
                : toast.type === 'warning'
                ? 'bg-amber-950/90 text-amber-200 border-amber-700/60'
                : 'bg-slate-900/90 text-slate-200 border-slate-700/60'
            }`}
          >
            {toast.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
            {toast.type === 'error' && <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />}
            {toast.type === 'warning' && <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />}
            {toast.type === 'info' && <Info className="w-4 h-4 text-cyan-400 shrink-0" />}
            <span>{toast.message}</span>
            <button
              onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
              className="pl-2 text-slate-400 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>

      {/* LEFT: Product Catalog & Fast Search Grid */}
      <div className="flex-1 flex flex-col border-r border-slate-800 overflow-hidden">
        {/* Top Controls: Search + Scanner Trigger */}
        <div className="p-4 border-b border-slate-800 bg-slate-900/60 flex items-center space-x-3">
          <div className="relative flex-1">
            {isSearching ? (
              <Loader2 className="w-5 h-5 absolute left-3.5 top-3 text-emerald-400 animate-spin" />
            ) : (
              <Search className="w-5 h-5 absolute left-3.5 top-3 text-slate-400" />
            )}
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && searchQuery.trim()) {
                  // Direct barcode scan fallback from search box
                  handleBarcodeScan(searchQuery.trim());
                  setSearchQuery('');
                }
              }}
              placeholder="Search product name, SKU, or type barcode + Enter (F2)..."
              className="w-full bg-slate-800/90 border border-slate-700 rounded-xl pl-11 pr-20 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500 placeholder-slate-400 transition-colors"
            />
            <div className="absolute right-3 top-2.5 flex items-center space-x-1.5">
              <span className="hidden sm:inline-block text-[10px] font-mono font-bold bg-slate-700/60 text-slate-400 px-1.5 py-0.5 rounded border border-slate-600/40">
                F2
              </span>
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="text-xs text-slate-400 hover:text-white px-1"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          <button
            onClick={() => setIsCameraOpen(true)}
            title="Scan Barcode via Camera"
            className="flex items-center space-x-2 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-slate-200 text-sm font-semibold transition-colors shrink-0 shadow-sm"
          >
            <Camera className="w-4 h-4 text-emerald-400" />
            <span className="hidden sm:inline">Camera Scan</span>
          </button>
        </div>

        {/* Category Filter Chips */}
        <div className="px-4 py-2.5 border-b border-slate-800 bg-slate-900/40 flex items-center space-x-2 overflow-x-auto no-scrollbar">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors flex items-center space-x-1 ${
                selectedCategory === cat
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {cat === 'All' && <Layers className="w-3 h-3 mr-1" />}
              <span>{cat}</span>
            </button>
          ))}
        </div>

        {/* Product Cards Grid */}
        <div className="flex-1 p-4 overflow-y-auto">
          {isLoadingCatalog ? (
            <div className="h-full flex flex-col items-center justify-center space-y-3 text-slate-500">
              <Loader2 className="w-8 h-8 text-emerald-400 animate-spin" />
              <p className="text-sm font-medium">Loading store inventory...</p>
            </div>
          ) : products.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center space-y-3 text-slate-500 text-center p-6">
              <Search className="w-12 h-12 text-slate-700" />
              <p className="text-sm font-semibold text-slate-400">No products found</p>
              <p className="text-xs text-slate-600 max-w-sm">
                Try searching a different keyword or scan a product barcode with your hardware scanner.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3.5">
              {products.map((prod) => {
                const isOutOfStock = prod.currentStock <= 0;
                const isLowStock = prod.currentStock > 0 && prod.currentStock <= prod.lowStockThreshold;

                return (
                  <button
                    key={prod.id}
                    disabled={isOutOfStock}
                    onClick={() => {
                      const res = addItem(prod, 1);
                      if (res.success) {
                        playScanBeep('success');
                        showToast('success', `Added "${prod.name}" (Qty: ${res.newQuantity})`);
                      } else {
                        playScanBeep('error');
                        showToast('warning', res.reason || 'Cannot add more to cart');
                      }
                    }}
                    className={`p-3.5 rounded-2xl border text-left flex flex-col justify-between transition-all group select-none relative ${
                      isOutOfStock
                        ? 'border-slate-800 bg-slate-900/30 opacity-50 cursor-not-allowed'
                        : 'border-slate-800 bg-slate-900/80 hover:bg-slate-800/80 hover:border-slate-700 active:scale-[0.98]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[10px] uppercase font-mono font-bold tracking-wider px-2 py-0.5 rounded bg-slate-800 text-slate-400">
                          {prod.category}
                        </span>
                        {isOutOfStock ? (
                          <span className="text-[10px] font-bold text-rose-400">Out of Stock</span>
                        ) : isLowStock ? (
                          <span className="text-[10px] font-bold text-amber-400">
                            {prod.currentStock} left
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-400 font-mono">
                            {prod.currentStock} in stock
                          </span>
                        )}
                      </div>
                      <h4 className="font-semibold text-sm text-slate-100 group-hover:text-emerald-400 transition-colors line-clamp-2">
                        {prod.name}
                      </h4>
                      <div className="flex items-center space-x-2 mt-1">
                        <span className="text-[11px] font-mono text-slate-400">{prod.sku}</span>
                        {prod.barcode && (
                          <span className="flex items-center text-[10px] font-mono text-slate-500">
                            <Barcode className="w-3 h-3 mr-0.5" />
                            {prod.barcode}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 pt-2 border-t border-slate-800/80 flex items-baseline justify-between">
                      <span className="text-base font-bold font-mono text-emerald-400">
                        {prod.sellingPrice.toFixed(2)}
                      </span>
                      <span className="text-xs font-semibold text-slate-400">{currency}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* RIGHT: Active Shopping Cart Panel */}
      <div className="w-full lg:w-96 xl:w-[420px] flex flex-col bg-slate-900 border-l border-slate-800 shrink-0">
        {/* Cart Header */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <ShoppingBag className="w-5 h-5 text-emerald-400" />
            <h3 className="font-bold text-base text-white">Current Cart</h3>
            <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-300 text-xs font-bold rounded-full">
              {itemCount}
            </span>
          </div>
          {items.length > 0 && (
            <button
              onClick={clearCart}
              title="Clear entire cart"
              className="text-xs text-slate-400 hover:text-rose-400 flex items-center space-x-1 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          )}
        </div>

        {/* Cart Item List */}
        <div className="flex-1 p-4 overflow-y-auto space-y-2.5">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-500 space-y-3">
              <ShoppingBag className="w-12 h-12 text-slate-700" />
              <p className="text-sm font-medium">Cart is empty</p>
              <p className="text-xs text-slate-600 max-w-[240px]">
                Scan an item barcode or click items in the catalog to begin selling.
              </p>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.product.id}
                className="p-3 bg-slate-800/60 rounded-xl border border-slate-700/60 flex flex-col space-y-2"
              >
                <div className="flex items-start justify-between">
                  <div className="pr-2">
                    <h5 className="text-sm font-semibold text-white leading-tight">
                      {item.product.name}
                    </h5>
                    <div className="flex items-center space-x-2 text-xs font-mono text-slate-400 mt-0.5">
                      <span>
                        {item.product.sellingPrice.toFixed(2)} {currency}
                      </span>
                      {item.lineDiscount > 0 && (
                        <span className="text-amber-400">
                          (-{item.lineDiscount.toFixed(2)} off)
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => removeItem(item.product.id)}
                    className="text-slate-400 hover:text-rose-400 p-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center justify-between pt-1">
                  {/* Stepper */}
                  <div className="flex items-center space-x-1 bg-slate-900 border border-slate-700 rounded-lg p-0.5">
                    <button
                      onClick={() => updateQuantity(item.product.id, item.quantity - 1)}
                      className="p-1 text-slate-400 hover:text-white hover:bg-slate-800 rounded transition-colors"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <input
                      type="number"
                      value={item.quantity}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        if (val > 0) {
                          if (val > item.product.currentStock) {
                            showToast('warning', `Only ${item.product.currentStock} units available.`);
                            updateQuantity(item.product.id, item.product.currentStock);
                          } else {
                            updateQuantity(item.product.id, val);
                          }
                        }
                      }}
                      className="w-10 text-center bg-transparent text-xs font-mono font-bold text-white focus:outline-none"
                    />
                    <button
                      disabled={item.quantity >= item.product.currentStock}
                      onClick={() => {
                        if (item.quantity >= item.product.currentStock) {
                          showToast('warning', `Only ${item.product.currentStock} available in stock.`);
                          return;
                        }
                        updateQuantity(item.product.id, item.quantity + 1);
                      }}
                      className="p-1 text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-40 disabled:hover:bg-transparent rounded transition-colors"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>

                  {/* Line Total */}
                  <div className="text-right">
                    <span className="text-sm font-bold font-mono text-emerald-400">
                      {(item.product.sellingPrice * item.quantity - item.lineDiscount).toFixed(2)} {currency}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Cart Sticky Totals Footer */}
        <div className="p-5 border-t border-slate-800 bg-slate-900 space-y-3">
          <div className="space-y-1.5 text-xs text-slate-300">
            <div className="flex justify-between">
              <span>Subtotal:</span>
              <span className="font-mono">
                {subtotal.toFixed(2)} {currency}
              </span>
            </div>
            {discountTotal > 0 && (
              <div className="flex justify-between text-amber-400">
                <span>Discounts Applied:</span>
                <span className="font-mono">
                  -{discountTotal.toFixed(2)} {currency}
                </span>
              </div>
            )}
            <div className="flex justify-between text-base font-bold text-white pt-2 border-t border-slate-800">
              <span>Grand Total:</span>
              <span className="text-xl font-mono text-emerald-400">
                {grandTotal.toFixed(2)} {currency}
              </span>
            </div>
          </div>

          {/* Checkout Trigger */}
          <button
            disabled={items.length === 0}
            onClick={() => setIsPaymentOpen(true)}
            className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-600 text-white font-bold rounded-xl shadow-lg shadow-emerald-950/40 flex items-center justify-center space-x-2 transition-all text-base select-none"
          >
            <CheckCircle2 className="w-5 h-5" />
            <span>Pay & Print</span>
            <span className="text-xs font-mono font-normal opacity-75 ml-1 bg-emerald-700/60 px-1.5 py-0.5 rounded border border-emerald-600/40">
              Space
            </span>
          </button>
        </div>
      </div>

      {/* Modals */}
      <CameraScannerModal
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        onScan={handleBarcodeScan}
      />

      <SplitPaymentModal
        isOpen={isPaymentOpen}
        onClose={() => setIsPaymentOpen(false)}
        totalAmount={grandTotal}
        currency={currency}
        onConfirm={handleCheckoutConfirm}
        isProcessing={isProcessingOrder}
      />

      <ThermalReceiptModal
        isOpen={isReceiptOpen}
        onClose={() => setIsReceiptOpen(false)}
        order={completedOrder}
      />
    </div>
  );
};
