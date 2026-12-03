import { CartItem, PaymentItem, Product, SalesOrder, Store, User } from '../types';

export interface QueuedOfflineOrder {
  id: string;
  createdAt: string;
  receiptNumber: string;
  payload: {
    items: Array<{ productId: string; quantity: number; lineDiscount: number }>;
    discountAmount: number;
    taxAmount: number;
    payments: Array<{
      paymentMethod: PaymentItem['paymentMethod'];
      amount: number;
      tendered: number;
      changeGiven: number;
      referenceCode?: string;
    }>;
  };
  previewOrder: SalesOrder;
  status: 'PENDING' | 'FAILED';
  lastError?: string;
}

const catalogKey = (storeId: string) => `pos_cached_catalog_${storeId}`;
const queueKey = (storeId: string) => `pos_offline_queue_${storeId}`;
const lastReceiptKey = (storeId: string) => `pos_last_receipt_${storeId}`;

export const isNetworkFailure = (err: unknown): boolean => {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  if (!(err instanceof Error)) return false;
  const msg = err.message.toLowerCase();
  return (
    err.name === 'TypeError' ||
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('network response was not json') ||
    msg.includes('load failed')
  );
};

export const saveCachedCatalog = (storeId: string, products: Product[]): void => {
  try {
    localStorage.setItem(catalogKey(storeId), JSON.stringify(products));
  } catch {
    // Ignore quota errors
  }
};

export const loadCachedCatalog = (storeId: string): Product[] => {
  try {
    const raw = localStorage.getItem(catalogKey(storeId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const filterCachedProducts = (
  products: Product[],
  query = '',
  category = 'All',
): Product[] => {
  const q = query.trim().toLowerCase();
  return products.filter((p) => {
    const matchesCat = category === 'All' || p.category === category;
    const matchesQuery =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      p.barcode.toLowerCase().includes(q);
    return matchesCat && matchesQuery;
  });
};

export const findCachedByBarcode = (products: Product[], code: string): Product | undefined => {
  const normalized = code.trim().toLowerCase();
  return products.find(
    (p) =>
      p.isActive &&
      (p.barcode.toLowerCase() === normalized || p.sku.toLowerCase() === normalized),
  );
};

export const decrementCachedCatalogStock = (
  storeId: string,
  soldItems: Array<{ productId: string; quantity: number }>,
): Product[] => {
  const current = loadCachedCatalog(storeId);
  if (current.length === 0) return current;
  const qtyMap = new Map(soldItems.map((s) => [s.productId, s.quantity]));
  const updated = current.map((p) => {
    const delta = qtyMap.get(p.id);
    if (!delta) return p;
    return { ...p, currentStock: Math.max(0, p.currentStock - delta) };
  });
  saveCachedCatalog(storeId, updated);
  return updated;
};

export const loadOfflineQueue = (storeId: string): QueuedOfflineOrder[] => {
  try {
    const raw = localStorage.getItem(queueKey(storeId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const saveOfflineQueue = (storeId: string, queue: QueuedOfflineOrder[]): void => {
  try {
    localStorage.setItem(queueKey(storeId), JSON.stringify(queue));
  } catch {
    // Ignore quota errors
  }
};

export const buildOfflineOrderRecord = (params: {
  store: Store;
  user: User;
  items: CartItem[];
  orderDiscount: number;
  payments: PaymentItem[];
  subtotal: number;
  grandTotal: number;
}): QueuedOfflineOrder => {
  const { store, user, items, orderDiscount, payments, subtotal, grandTotal } = params;
  const now = new Date();
  const datePart = now.toISOString().slice(0, 10).replace(/-/g, '');
  const randomPart = Math.floor(1000 + Math.random() * 9000);
  const id = `offline_${Date.now()}_${randomPart}`;
  const receiptNumber = `OFFLINE-${datePart}-${randomPart}`;

  const payload = {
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

  const previewOrder: SalesOrder = {
    id,
    storeId: store.id,
    receiptNumber,
    cashierId: user.id,
    cashier: { name: user.name, email: user.email },
    store: {
      name: store.name,
      phone: store.phone || undefined,
      address: store.address || undefined,
      currency: store.currency || 'ETB',
    },
    subtotal,
    discountAmount: orderDiscount,
    taxAmount: 0,
    grandTotal,
    status: 'COMPLETED',
    createdAt: now.toISOString(),
    items: items.map((i, idx) => ({
      id: `${id}_item_${idx}`,
      productId: i.product.id,
      productName: i.product.name,
      quantity: i.quantity,
      unitPrice: i.product.sellingPrice,
      lineDiscount: i.lineDiscount,
      lineTotal: Math.max(0, i.product.sellingPrice * i.quantity - i.lineDiscount),
    })),
    payments: payments.map((p, idx) => ({
      id: `${id}_pay_${idx}`,
      paymentMethod: p.paymentMethod,
      amount: p.amount,
      tendered: p.tendered,
      changeGiven: p.changeGiven,
      referenceCode: p.referenceCode,
    })),
  };

  return {
    id,
    createdAt: now.toISOString(),
    receiptNumber,
    payload,
    previewOrder,
    status: 'PENDING',
  };
};

export const saveLastReceipt = (storeId: string, order: SalesOrder): void => {
  try {
    localStorage.setItem(lastReceiptKey(storeId), JSON.stringify(order));
  } catch {
    // ignore
  }
};

export const loadLastReceipt = (storeId: string): SalesOrder | null => {
  try {
    const raw = localStorage.getItem(lastReceiptKey(storeId));
    if (!raw) return null;
    return JSON.parse(raw) as SalesOrder;
  } catch {
    return null;
  }
};
