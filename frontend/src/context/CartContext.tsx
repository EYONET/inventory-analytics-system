import React, { createContext, useContext, useState, useEffect } from 'react';
import { Product, CartItem } from '../types';

export interface AddItemResult {
  success: boolean;
  reason?: string;
  newQuantity?: number;
}

export interface HeldCart {
  id: string;
  createdAt: string;
  label: string;
  items: CartItem[];
  orderDiscount: number;
  grandTotal: number;
}

interface CartContextType {
  items: CartItem[];
  orderDiscount: number;
  taxAmount: number;
  heldCarts: HeldCart[];
  addItem: (product: Product, quantity?: number) => AddItemResult;
  updateQuantity: (productId: string, quantity: number) => boolean;
  removeItem: (productId: string) => void;
  setLineDiscount: (productId: string, discount: number) => void;
  setOrderDiscount: (discount: number) => void;
  clearCart: () => void;
  parkCurrentCart: (label: string) => HeldCart | null;
  recallCart: (cartId: string) => boolean;
  deleteHeldCart: (cartId: string) => void;
  subtotal: number;
  discountTotal: number;
  grandTotal: number;
  itemCount: number;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

const CART_STORAGE_KEY = 'pos_active_cart_v1';
const HELD_CARTS_STORAGE_KEY = 'pos_held_carts_v1';

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Rehydrate initial cart from localStorage
  const [items, setItems] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {
      console.warn('Failed to rehydrate cart from storage:', e);
    }
    return [];
  });

  const [orderDiscount, setOrderDiscount] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(`${CART_STORAGE_KEY}_discount`);
      if (saved) return parseFloat(saved) || 0;
    } catch {
      // ignore
    }
    return 0;
  });

  const [heldCarts, setHeldCarts] = useState<HeldCart[]>(() => {
    try {
      const saved = localStorage.getItem(HELD_CARTS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [taxAmount] = useState<number>(0);

  // Sync active cart to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
      localStorage.setItem(`${CART_STORAGE_KEY}_discount`, orderDiscount.toString());
    } catch (e) {
      console.warn('Failed to save cart to storage:', e);
    }
  }, [items, orderDiscount]);

  // Sync held carts to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(HELD_CARTS_STORAGE_KEY, JSON.stringify(heldCarts));
    } catch (e) {
      console.warn('Failed to save held carts to storage:', e);
    }
  }, [heldCarts]);

  const addItem = (product: Product, quantity = 1): AddItemResult => {
    if (product.currentStock <= 0) {
      return { success: false, reason: `"${product.name}" is completely out of stock.` };
    }

    let result: AddItemResult = { success: true };

    setItems((prev) => {
      const existingIndex = prev.findIndex((i) => i.product.id === product.id);

      if (existingIndex > -1) {
        const existingQty = prev[existingIndex].quantity;
        const targetQty = existingQty + quantity;

        if (targetQty > product.currentStock) {
          result = {
            success: false,
            reason: `Only ${product.currentStock} units available for "${product.name}" (${existingQty} already in cart).`,
            newQuantity: existingQty,
          };
          return prev;
        }

        const updated = [...prev];
        updated[existingIndex] = {
          ...updated[existingIndex],
          quantity: targetQty,
        };
        result = { success: true, newQuantity: targetQty };
        return updated;
      }

      if (quantity > product.currentStock) {
        result = {
          success: false,
          reason: `Only ${product.currentStock} units available for "${product.name}".`,
          newQuantity: 0,
        };
        return prev;
      }

      result = { success: true, newQuantity: quantity };
      return [...prev, { product, quantity, lineDiscount: 0 }];
    });

    return result;
  };

  const updateQuantity = (productId: string, quantity: number): boolean => {
    if (quantity <= 0) {
      removeItem(productId);
      return true;
    }

    let success = true;
    setItems((prev) =>
      prev.map((i) => {
        if (i.product.id === productId) {
          if (quantity > i.product.currentStock) {
            success = false;
            return i;
          }
          return { ...i, quantity };
        }
        return i;
      })
    );

    return success;
  };

  const removeItem = (productId: string) => {
    setItems((prev) => prev.filter((i) => i.product.id !== productId));
  };

  const setLineDiscount = (productId: string, discount: number) => {
    setItems((prev) =>
      prev.map((i) =>
        i.product.id === productId ? { ...i, lineDiscount: Math.max(0, discount) } : i
      )
    );
  };

  const clearCart = () => {
    setItems([]);
    setOrderDiscount(0);
    try {
      localStorage.removeItem(CART_STORAGE_KEY);
      localStorage.removeItem(`${CART_STORAGE_KEY}_discount`);
    } catch {
      // ignore
    }
  };

  // Hold / Park current sale
  const parkCurrentCart = (label: string): HeldCart | null => {
    if (items.length === 0) return null;

    const currentSubtotal = items.reduce((s, i) => s + i.product.sellingPrice * i.quantity, 0);
    const currentDiscounts = items.reduce((s, i) => s + i.lineDiscount, 0) + orderDiscount;
    const currentTotal = Math.max(0, currentSubtotal - currentDiscounts);

    const heldItem: HeldCart = {
      id: `hold_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      createdAt: new Date().toISOString(),
      label: label.trim() || `Hold #${heldCarts.length + 1}`,
      items: [...items],
      orderDiscount,
      grandTotal: currentTotal,
    };

    setHeldCarts((prev) => [heldItem, ...prev]);
    clearCart();
    return heldItem;
  };

  // Recall parked sale
  const recallCart = (cartId: string): boolean => {
    const target = heldCarts.find((c) => c.id === cartId);
    if (!target) return false;

    // Load held items into current cart
    setItems(target.items);
    setOrderDiscount(target.orderDiscount);

    // Remove from held carts
    setHeldCarts((prev) => prev.filter((c) => c.id !== cartId));
    return true;
  };

  // Delete held cart
  const deleteHeldCart = (cartId: string) => {
    setHeldCarts((prev) => prev.filter((c) => c.id !== cartId));
  };

  const subtotal = items.reduce(
    (sum, item) => sum + item.product.sellingPrice * item.quantity,
    0
  );

  const lineDiscounts = items.reduce((sum, item) => sum + item.lineDiscount, 0);
  const discountTotal = lineDiscounts + orderDiscount;
  const grandTotal = Math.max(0, subtotal - discountTotal + taxAmount);
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        items,
        orderDiscount,
        taxAmount,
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
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = (): CartContextType => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
};
