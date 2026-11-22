import React, { createContext, useContext, useState } from 'react';
import { Product, CartItem } from '../types';

export interface AddItemResult {
  success: boolean;
  reason?: string;
  newQuantity?: number;
}

interface CartContextType {
  items: CartItem[];
  orderDiscount: number;
  taxAmount: number;
  addItem: (product: Product, quantity?: number) => AddItemResult;
  updateQuantity: (productId: string, quantity: number) => boolean;
  removeItem: (productId: string) => void;
  setLineDiscount: (productId: string, discount: number) => void;
  setOrderDiscount: (discount: number) => void;
  clearCart: () => void;
  subtotal: number;
  discountTotal: number;
  grandTotal: number;
  itemCount: number;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<CartItem[]>([]);
  const [orderDiscount, setOrderDiscount] = useState<number>(0);
  const [taxAmount] = useState<number>(0);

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
        addItem,
        updateQuantity,
        removeItem,
        setLineDiscount,
        setOrderDiscount,
        clearCart,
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
