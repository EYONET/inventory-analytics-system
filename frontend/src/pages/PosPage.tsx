import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { api } from '../services/api';
import { Product, PaymentItem, SalesOrder, CartItem } from '../types';
import { useBarcodeScanner, playScanBeep } from '../hooks/useBarcodeScanner';
import { CameraScannerModal } from '../components/CameraScannerModal';
import { SplitPaymentModal } from '../components/SplitPaymentModal';
import { ThermalReceiptModal } from '../components/ThermalReceiptModal';
import { DiscountModal } from '../components/DiscountModal';
import { HeldCartsModal, HeldCart } from '../components/HeldCartsModal';
import { OfflineQueueModal } from '../components/OfflineQueueModal';
import {
  QueuedOfflineOrder,
  buildOfflineOrderRecord,
  decrementCachedCatalogStock,
  filterCachedProducts,
  findCachedByBarcode,
  isNetworkFailure,
  loadCachedCatalog,
  loadLastReceipt,
  loadOfflineQueue,
  saveCachedCatalog,
  saveLastReceipt,
  saveOfflineQueue,
} from '../utils/offlinePos';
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
  Percent,
  Bookmark,
  Tag,
  AlertCircle,
  Wifi,
  WifiOff,
  RefreshCw,
  Printer,
} from 'lucide-react';

interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'warning' | 'info';
  message: string;
}

export const PosPage: React.FC = () => {
  const { store, user } = useAuth();
  const {
    items,
    orderDiscount,
    heldCarts,
    addItem,
    updateQuantity,
    removeItem,
    setLineDiscount,
    setOrderDiscount,
    clearCart,
    parkCurrentCart,
    recallCart,
    deleteHeldCart,
    subtotal,
    discountTotal,
    grandTotal,
    itemCount,
  } = useCart();

  const storeId = store?.id || user?.storeId || 'default';
  const currency = store?.currency || 'ETB';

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

  // Module 3B Modals
  const [discountModalItem, setDiscountModalItem] = useState<CartItem | null>(null);
  const [isOrderDiscountOpen, setIsOrderDiscountOpen] = useState(false);
  const [isHeldCartsOpen, setIsHeldCartsOpen] = useState(false);
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);

  // Module 3C & 3D: Reprint Last Receipt + Offline Mode & Queue
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [isUsingCachedCatalog, setIsUsingCachedCatalog] = useState(false);
  const [offlineQueue, setOfflineQueue] = useState<QueuedOfflineOrder[]>(() =>
    loadOfflineQueue(storeId),
  );
  const [isSyncingQueue, setIsSyncingQueue] = useState(false);
  const [isQueueModalOpen, setIsQueueModalOpen] = useState(false);
  const [lastReceipt, setLastReceipt] = useState<SalesOrder | null>(() => loadLastReceipt(storeId));

  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchTimeoutRef = useRef<any>(null);

  // Floating Toast dispatcher
  const showToast = useCallback((type: 'success' | 'error' | 'warning' | 'info', message: string) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  // Keep offline queue and last receipt synced with storeId changes
  useEffect(() => {
    setOfflineQueue(loadOfflineQueue(storeId));
    setLastReceipt(loadLastReceipt(storeId));
  }, [storeId]);

  // Fetch products from server with automatic localStorage offline fallback
  const fetchProducts = useCallback(
    async (query = '', category = 'All', isInitial = false) => {
      try {
        if (isInitial) setIsLoadingCatalog(true);
        else setIsSearching(true);

        if (!navigator.onLine) {
          const cached = loadCachedCatalog(storeId);
          setProducts(filterCachedProducts(cached, query, category));
          const uniqueCats = Array.from(new Set(cached.map((p) => p.category)));
          setCategories(['All', ...uniqueCats]);
          setIsUsingCachedCatalog(true);
          return;
        }

        const params: { search?: string; category?: string; activeOnly: boolean } = {
          activeOnly: true,
        };
        if (query.trim()) params.search = query.trim();
        if (category && category !== 'All') params.category = category;

        const data = await api.getProducts(params);
        setProducts(data);
        setIsUsingCachedCatalog(false);
        setIsOnline(true);

        // Cache full catalog whenever fetching unfiltered list
        if (!query.trim() && category === 'All') {
          saveCachedCatalog(storeId, data);
          const uniqueCats = Array.from(new Set(data.map((p) => p.category))) as string[];
          setCategories(['All', ...uniqueCats]);
        }
      } catch (err: any) {
        if (isNetworkFailure(err)) {
          setIsOnline(false);
          const cached = loadCachedCatalog(storeId);
          setProducts(filterCachedProducts(cached, query, category));
          const uniqueCats = Array.from(new Set(cached.map((p) => p.category)));
          if (uniqueCats.length > 0) setCategories(['All', ...uniqueCats]);
          setIsUsingCachedCatalog(true);
          if (isInitial) {
            showToast('warning', 'Offline mode active — loaded cached store catalog.');
          }
        } else {
          showToast('error', err.message || 'Failed to load products from server');
        }
      } finally {
        setIsLoadingCatalog(false);
        setIsSearching(false);
      }
    },
    [storeId, showToast],
  );

  // Initial load
  useEffect(() => {
    fetchProducts('', 'All', true);
  }, [fetchProducts]);

  // Debounced server/local search when search query or category changes
  useEffect(() => {
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);

    searchTimeoutRef.current = setTimeout(() => {
      fetchProducts(searchQuery, selectedCategory, false);
    }, 280);

    return () => {
      if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    };
  }, [searchQuery, selectedCategory, fetchProducts]);

  // Sync queued offline orders back to server
  const syncOfflineOrders = useCallback(async () => {
    const currentQueue = loadOfflineQueue(storeId);
    if (currentQueue.length === 0 || !navigator.onLine || isSyncingQueue) return;

    setIsSyncingQueue(true);
    let syncedCount = 0;
    const remaining: QueuedOfflineOrder[] = [];

    for (const entry of currentQueue) {
      try {
        await api.checkout(entry.payload);
        syncedCount += 1;
      } catch (err: any) {
        remaining.push({
          ...entry,
          status: isNetworkFailure(err) ? 'PENDING' : 'FAILED',
          lastError: err.message || 'Failed to sync order',
        });
      }
    }

    saveOfflineQueue(storeId, remaining);
    setOfflineQueue(remaining);
    setIsSyncingQueue(false);

    if (syncedCount > 0) {
      showToast('success', `Synced ${syncedCount} offline sale(s) to cloud database.`);
      fetchProducts(searchQuery, selectedCategory, false);
    }
    if (remaining.some((r) => r.status === 'FAILED')) {
      showToast('error', 'Some offline orders failed validation — review in Sync Queue.');
    }
  }, [storeId, isSyncingQueue, showToast, fetchProducts, searchQuery, selectedCategory]);

  // Listen to browser online / offline events
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      showToast('info', 'Internet connection restored. Refreshing catalog...');
      fetchProducts(searchQuery, selectedCategory, false);
      syncOfflineOrders();
    };
    const handleOffline = () => {
      setIsOnline(false);
      setIsUsingCachedCatalog(true);
      showToast('warning', 'Connection lost — switched to Offline POS Mode.');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [fetchProducts, searchQuery, selectedCategory, showToast, syncOfflineOrders]);

  // Handle Barcode Lookups (from Hardware Wedge or Camera) with Offline Fallback
  const handleBarcodeScan = async (scannedCode: string) => {
    try {
      let product: Product | undefined;

      if (!navigator.onLine) {
        product = findCachedByBarcode(loadCachedCatalog(storeId), scannedCode);
      } else {
        try {
          product = await api.getProductByBarcode(scannedCode);
        } catch (err: any) {
          if (isNetworkFailure(err)) {
            setIsOnline(false);
            setIsUsingCachedCatalog(true);
            product = findCachedByBarcode(loadCachedCatalog(storeId), scannedCode);
          } else {
            throw err;
          }
        }
      }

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
    } catch {
      playScanBeep('error');
      showToast('error', `Barcode not registered: ${scannedCode}`);
    }
  };

  const isAnyModalOpen =
    isPaymentOpen ||
    isCameraOpen ||
    isReceiptOpen ||
    !!discountModalItem ||
    isOrderDiscountOpen ||
    isHeldCartsOpen ||
    isClearConfirmOpen ||
    isQueueModalOpen;

  useBarcodeScanner({
    onScan: handleBarcodeScan,
    enabled: !isAnyModalOpen,
  });

  // Global POS Keyboard Shortcuts (F2: search, Space: checkout, Esc: clear/close)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      } else if (
        e.code === 'Space' &&
        (e.target as HTMLElement).tagName !== 'INPUT' &&
        items.length > 0 &&
        !isAnyModalOpen
      ) {
        e.preventDefault();
        setIsPaymentOpen(true);
      } else if (e.key === 'Escape') {
        if (isPaymentOpen) setIsPaymentOpen(false);
        if (isCameraOpen) setIsCameraOpen(false);
        if (isReceiptOpen) setIsReceiptOpen(false);
        if (discountModalItem) setDiscountModalItem(null);
        if (isOrderDiscountOpen) setIsOrderDiscountOpen(false);
        if (isHeldCartsOpen) setIsHeldCartsOpen(false);
        if (isClearConfirmOpen) setIsClearConfirmOpen(false);
        if (isQueueModalOpen) setIsQueueModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    items.length,
    isPaymentOpen,
    isCameraOpen,
    isReceiptOpen,
    discountModalItem,
    isOrderDiscountOpen,
    isHeldCartsOpen,
    isClearConfirmOpen,
    isQueueModalOpen,
    isAnyModalOpen,
  ]);

  const queueSaleOffline = (payments: PaymentItem[]) => {
    if (!store || !user) return;
    const queued = buildOfflineOrderRecord({
      store,
      user,
      items,
      orderDiscount,
      payments,
      subtotal,
      grandTotal,
    });

    const updatedQueue = [...loadOfflineQueue(storeId), queued];
    saveOfflineQueue(storeId, updatedQueue);
    setOfflineQueue(updatedQueue);

    // Deduct from local cached catalog immediately
    const updatedCatalog = decrementCachedCatalogStock(storeId, queued.payload.items);
    setProducts(filterCachedProducts(updatedCatalog, searchQuery, selectedCategory));

    saveLastReceipt(storeId, queued.previewOrder);
    setLastReceipt(queued.previewOrder);
    setCompletedOrder(queued.previewOrder);
    clearCart();
    setIsPaymentOpen(false);
    setIsReceiptOpen(true);
    showToast(
      'warning',
      `Offline sale queued (${queued.receiptNumber}). Will sync automatically once online.`,
    );
  };

  // Checkout submission to backend with automatic offline queuing fallback
  const handleCheckoutConfirm = async (payments: PaymentItem[]) => {
    setIsProcessingOrder(true);
    try {
      if (!navigator.onLine) {
        setIsOnline(false);
        queueSaleOffline(payments);
        return;
      }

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
      setIsOnline(true);
      saveLastReceipt(storeId, completed);
      setLastReceipt(completed);
      setCompletedOrder(completed);
      clearCart();
      setIsPaymentOpen(false);
      setIsReceiptOpen(true);
      showToast('success', `Order #${completed.receiptNumber} successfully created!`);

      fetchProducts(searchQuery, selectedCategory, false);
    } catch (err: any) {
      if (isNetworkFailure(err)) {
        setIsOnline(false);
        setIsUsingCachedCatalog(true);
        queueSaleOffline(payments);
        return;
      }
      throw err;
    } finally {
      setIsProcessingOrder(false);
    }
  };

  const handleParkSale = (label: string) => {
    const parked = parkCurrentCart(label);
    if (parked) {
      showToast('success', `Sale parked as "${parked.label}" (${parked.items.length} items)`);
      setIsHeldCartsOpen(false);
    }
  };

  const handleRecallSale = (cart: HeldCart) => {
    if (items.length > 0) {
      parkCurrentCart(
        `Auto-parked (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`,
      );
    }
    recallCart(cart.id);
    showToast('success', `Resumed sale "${cart.label}"`);
    setIsHeldCartsOpen(false);
  };

  const handleDiscardOfflineOrder = (id: string) => {
    const updated = offlineQueue.filter((q) => q.id !== id);
    saveOfflineQueue(storeId, updated);
    setOfflineQueue(updated);
    showToast('info', 'Removed entry from offline queue.');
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
        {/* Top Controls: Search + Connectivity Status + Scanner Trigger */}
        <div className="p-4 border-b border-slate-800 bg-slate-900/60 flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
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

          {/* Connectivity & Offline Sync Pill */}
          <button
            onClick={() => setIsQueueModalOpen(true)}
            title={
              isOnline && !isUsingCachedCatalog
                ? 'Connected to cloud database'
                : 'Offline Mode — view pending queue'
            }
            className={`flex items-center space-x-1.5 px-3 py-2.5 rounded-xl border text-xs font-bold transition-colors shrink-0 ${
              !isOnline || isUsingCachedCatalog
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                : offlineQueue.length > 0
                ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
                : 'bg-slate-800/80 border-slate-700 text-emerald-400'
            }`}
          >
            {!isOnline || isUsingCachedCatalog ? (
              <WifiOff className="w-4 h-4 text-amber-400" />
            ) : isSyncingQueue ? (
              <RefreshCw className="w-4 h-4 animate-spin text-cyan-400" />
            ) : (
              <Wifi className="w-4 h-4 text-emerald-400" />
            )}
            <span className="hidden xl:inline">
              {!isOnline || isUsingCachedCatalog ? 'Offline Mode' : 'Online'}
            </span>
            {offlineQueue.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-slate-950 font-mono text-[10px]">
                {offlineQueue.length}
              </span>
            )}
          </button>

          {/* Reprint Last Receipt Button */}
          {lastReceipt && (
            <button
              onClick={() => {
                setCompletedOrder(lastReceipt);
                setIsReceiptOpen(true);
              }}
              title={`Reprint receipt #${lastReceipt.receiptNumber}`}
              className="flex items-center space-x-1.5 px-3 py-2.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-slate-200 text-xs font-semibold transition-colors shrink-0"
            >
              <Printer className="w-4 h-4 text-emerald-400" />
              <span className="hidden md:inline">Reprint Last</span>
            </button>
          )}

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
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <ShoppingBag className="w-5 h-5 text-emerald-400" />
            <h3 className="font-bold text-base text-white">Current Cart</h3>
            <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-300 text-xs font-bold rounded-full">
              {itemCount}
            </span>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={() => setIsHeldCartsOpen(true)}
              title="Park current cart or view held sales"
              className={`flex items-center space-x-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
                heldCarts.length > 0
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 hover:bg-amber-500/30'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span>{heldCarts.length > 0 ? `Held (${heldCarts.length})` : 'Park Sale'}</span>
            </button>

            {items.length > 0 && (
              <button
                onClick={() => setIsClearConfirmOpen(true)}
                title="Clear entire cart"
                className="text-xs text-slate-400 hover:text-rose-400 flex items-center space-x-1 p-1 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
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
                  <div className="pr-2 flex-1">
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

                  <div className="flex items-center space-x-1">
                    <button
                      onClick={() => setDiscountModalItem(item)}
                      title="Apply item discount"
                      className={`p-1.5 rounded-lg text-xs font-bold transition-colors ${
                        item.lineDiscount > 0
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                          : 'text-slate-400 hover:text-amber-300 hover:bg-slate-750'
                      }`}
                    >
                      <Tag className="w-3.5 h-3.5" />
                    </button>

                    <button
                      onClick={() => removeItem(item.product.id)}
                      title="Remove item"
                      className="text-slate-400 hover:text-rose-400 p-1.5 rounded-lg hover:bg-slate-750"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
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

                  <div className="text-right">
                    <span className="text-sm font-bold font-mono text-emerald-400">
                      {(item.product.sellingPrice * item.quantity - item.lineDiscount).toFixed(2)}{' '}
                      {currency}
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
            <div className="flex justify-between items-center">
              <span>Subtotal:</span>
              <span className="font-mono">
                {subtotal.toFixed(2)} {currency}
              </span>
            </div>

            <div className="flex justify-between items-center">
              <button
                onClick={() => setIsOrderDiscountOpen(true)}
                className="text-[11px] text-amber-400 hover:text-amber-300 flex items-center space-x-1 underline decoration-dashed"
              >
                <Percent className="w-3 h-3" />
                <span>{orderDiscount > 0 ? 'Edit Order Discount' : '+ Add Order Discount'}</span>
              </button>
              {discountTotal > 0 && (
                <span className="font-mono text-amber-400 font-bold">
                  -{discountTotal.toFixed(2)} {currency}
                </span>
              )}
            </div>

            <div className="flex justify-between text-base font-bold text-white pt-2 border-t border-slate-800">
              <span>Grand Total:</span>
              <span className="text-xl font-mono text-emerald-400">
                {grandTotal.toFixed(2)} {currency}
              </span>
            </div>
          </div>

          <button
            disabled={items.length === 0}
            onClick={() => setIsPaymentOpen(true)}
            className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-600 text-white font-bold rounded-xl shadow-lg shadow-emerald-950/40 flex items-center justify-center space-x-2 transition-all text-base select-none"
          >
            <CheckCircle2 className="w-5 h-5" />
            <span>{!isOnline ? 'Queue Offline & Print' : 'Pay & Print'}</span>
            <span className="text-xs font-mono font-normal opacity-75 ml-1 bg-emerald-700/60 px-1.5 py-0.5 rounded border border-emerald-600/40">
              Space
            </span>
          </button>
        </div>
      </div>

      {/* Clear Cart Confirmation Dialog */}
      {isClearConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-sm p-5 space-y-4 shadow-2xl">
            <div className="flex items-center space-x-3 text-rose-400">
              <AlertCircle className="w-6 h-6" />
              <h3 className="font-bold text-base text-white">Clear Active Cart?</h3>
            </div>
            <p className="text-xs text-slate-400">
              This will remove all {itemCount} items from the current cart. You can also park the sale instead if you want to resume it later.
            </p>
            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                onClick={() => setIsClearConfirmOpen(false)}
                className="py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  clearCart();
                  showToast('info', 'Cart cleared.');
                  setIsClearConfirmOpen(false);
                }}
                className="py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs rounded-xl shadow-md transition-colors"
              >
                Clear Cart
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Line Item Discount Modal */}
      {discountModalItem && (
        <DiscountModal
          isOpen={!!discountModalItem}
          onClose={() => setDiscountModalItem(null)}
          item={discountModalItem}
          currency={currency}
          onApply={(amount) => {
            setLineDiscount(discountModalItem.product.id, amount);
            showToast(
              'success',
              amount > 0
                ? `Discount of ${amount.toFixed(2)} ${currency} applied to "${discountModalItem.product.name}"`
                : `Discount removed from "${discountModalItem.product.name}"`,
            );
          }}
        />
      )}

      {/* Order-Level Discount Modal */}
      {isOrderDiscountOpen && (
        <DiscountModal
          isOpen={isOrderDiscountOpen}
          onClose={() => setIsOrderDiscountOpen(false)}
          orderSubtotal={subtotal}
          currency={currency}
          onApply={(amount) => {
            setOrderDiscount(amount);
            showToast(
              'success',
              amount > 0
                ? `Order discount of ${amount.toFixed(2)} ${currency} applied`
                : 'Order discount removed',
            );
          }}
        />
      )}

      {/* Held & Parked Sales Modal */}
      <HeldCartsModal
        isOpen={isHeldCartsOpen}
        onClose={() => setIsHeldCartsOpen(false)}
        heldCarts={heldCarts}
        onRecall={handleRecallSale}
        onDelete={(id) => {
          deleteHeldCart(id);
          showToast('info', 'Parked sale discarded');
        }}
        onHoldCurrent={handleParkSale}
        hasCurrentItems={items.length > 0}
        currentGrandTotal={grandTotal}
        currency={currency}
      />

      {/* Offline Sales Queue Modal */}
      <OfflineQueueModal
        isOpen={isQueueModalOpen}
        onClose={() => setIsQueueModalOpen(false)}
        queue={offlineQueue}
        isOnline={isOnline}
        isSyncing={isSyncingQueue}
        currency={currency}
        onSyncAll={syncOfflineOrders}
        onDiscard={handleDiscardOfflineOrder}
        onViewReceipt={(order) => {
          setCompletedOrder(order);
          setIsReceiptOpen(true);
        }}
      />

      {/* Camera Scanner Modal */}
      <CameraScannerModal
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        onScan={handleBarcodeScan}
      />

      {/* Split Payment Modal */}
      <SplitPaymentModal
        isOpen={isPaymentOpen}
        onClose={() => setIsPaymentOpen(false)}
        totalAmount={grandTotal}
        currency={currency}
        onConfirm={handleCheckoutConfirm}
        isProcessing={isProcessingOrder}
      />

      {/* Thermal Receipt Modal */}
      <ThermalReceiptModal
        isOpen={isReceiptOpen}
        onClose={() => setIsReceiptOpen(false)}
        order={completedOrder}
      />
    </div>
  );
};
