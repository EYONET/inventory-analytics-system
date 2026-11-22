import React, { useState, useEffect } from 'react';
import { X, Percent, DollarSign, Check, AlertCircle } from 'lucide-react';
import { CartItem } from '../types';

interface DiscountModalProps {
  isOpen: boolean;
  onClose: () => void;
  item?: CartItem | null; // If null, this is an Order-level discount
  orderSubtotal?: number;
  currency: string;
  onApply: (discountAmount: number, reason?: string) => void;
  maxDiscountPercent?: number; // Store policy max discount, default 30%
}

export const DiscountModal: React.FC<DiscountModalProps> = ({
  isOpen,
  onClose,
  item,
  orderSubtotal = 0,
  currency,
  onApply,
  maxDiscountPercent = 30,
}) => {
  const [discountType, setDiscountType] = useState<'PERCENT' | 'FIXED'>('PERCENT');
  const [inputValue, setInputValue] = useState<string>('');
  const [reason, setReason] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const basePrice = item ? item.product.sellingPrice * item.quantity : orderSubtotal;
  const currentDiscount = item ? item.lineDiscount : 0;

  useEffect(() => {
    if (isOpen) {
      setInputValue(currentDiscount > 0 ? currentDiscount.toString() : '');
      setDiscountType(currentDiscount > 0 ? 'FIXED' : 'PERCENT');
      setReason('');
      setError(null);
    }
  }, [isOpen, currentDiscount]);

  if (!isOpen) return null;

  const numVal = parseFloat(inputValue) || 0;
  let calculatedDiscount = 0;

  if (discountType === 'PERCENT') {
    calculatedDiscount = (basePrice * numVal) / 100;
  } else {
    calculatedDiscount = numVal;
  }

  // Cap at base price
  calculatedDiscount = Math.min(basePrice, Math.max(0, calculatedDiscount));
  const finalPrice = Math.max(0, basePrice - calculatedDiscount);
  const discountPercentOfBase = basePrice > 0 ? (calculatedDiscount / basePrice) * 100 : 0;

  const handlePresetPercent = (pct: number) => {
    setDiscountType('PERCENT');
    setInputValue(pct.toString());
    setError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (numVal < 0) {
      setError('Discount value cannot be negative');
      return;
    }

    if (discountPercentOfBase > maxDiscountPercent) {
      setError(
        `Discount of ${discountPercentOfBase.toFixed(1)}% exceeds the store maximum allowed limit of ${maxDiscountPercent}%`
      );
      return;
    }

    if (calculatedDiscount > basePrice) {
      setError(`Discount cannot exceed the total amount of ${basePrice.toFixed(2)} ${currency}`);
      return;
    }

    onApply(Math.round(calculatedDiscount * 100) / 100, reason);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div>
            <h3 className="text-base font-bold text-white flex items-center space-x-2">
              <Percent className="w-4 h-4 text-emerald-400" />
              <span>{item ? `Item Discount: ${item.product.name}` : 'Overall Order Discount'}</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5 font-mono">
              Base Price: {basePrice.toFixed(2)} {currency} (Max allowed: {maxDiscountPercent}%)
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="p-3 bg-rose-950/80 border border-rose-800/80 rounded-xl flex items-start space-x-2 text-rose-200 text-xs">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Toggle Type: Percentage vs Fixed ETB */}
          <div className="grid grid-cols-2 gap-2 bg-slate-950 p-1 rounded-xl border border-slate-800">
            <button
              type="button"
              onClick={() => {
                setDiscountType('PERCENT');
                setInputValue('');
              }}
              className={`py-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center space-x-1.5 ${
                discountType === 'PERCENT'
                  ? 'bg-emerald-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Percent className="w-3.5 h-3.5" />
              <span>Percentage (%)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setDiscountType('FIXED');
                setInputValue('');
              }}
              className={`py-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center space-x-1.5 ${
                discountType === 'FIXED'
                  ? 'bg-emerald-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <DollarSign className="w-3.5 h-3.5" />
              <span>Fixed ({currency})</span>
            </button>
          </div>

          {/* Quick Presets for Percentage */}
          {discountType === 'PERCENT' && (
            <div className="flex items-center space-x-2">
              <span className="text-[11px] text-slate-400 font-medium">Quick %:</span>
              {[5, 10, 15, 20].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => handlePresetPercent(pct)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold border transition-colors ${
                    numVal === pct && discountType === 'PERCENT'
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : 'bg-slate-800/80 text-slate-300 border-slate-700 hover:bg-slate-700'
                  }`}
                >
                  {pct}%
                </button>
              ))}
            </div>
          )}

          {/* Input field */}
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              {discountType === 'PERCENT' ? 'Discount Percentage (%)' : `Discount Amount (${currency})`}
            </label>
            <div className="relative">
              <input
                type="number"
                step="any"
                min="0"
                autoFocus
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder={discountType === 'PERCENT' ? 'e.g. 10' : `e.g. 50 ${currency}`}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-base font-mono font-bold text-white focus:outline-none focus:border-emerald-500 placeholder-slate-600"
              />
              <span className="absolute right-4 top-3 text-xs font-mono text-slate-400 font-bold">
                {discountType === 'PERCENT' ? '%' : currency}
              </span>
            </div>
          </div>

          {/* Reason field (optional for audit) */}
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Discount Reason / Manager Note (Optional)
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Customer loyalty, slight packaging flaw, promotional"
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2 text-xs text-white focus:outline-none focus:border-emerald-500 placeholder-slate-600"
            />
          </div>

          {/* Live Discount Impact Summary Card */}
          <div className="p-3.5 bg-slate-950 rounded-xl border border-slate-800 space-y-1.5 text-xs font-mono">
            <div className="flex justify-between text-slate-400">
              <span>Original Amount:</span>
              <span>{basePrice.toFixed(2)} {currency}</span>
            </div>
            <div className="flex justify-between text-amber-400 font-semibold">
              <span>Discount Deduction:</span>
              <span>
                -{calculatedDiscount.toFixed(2)} {currency} ({discountPercentOfBase.toFixed(1)}%)
              </span>
            </div>
            <div className="flex justify-between text-emerald-400 font-bold text-sm pt-1 border-t border-slate-800">
              <span>New Total:</span>
              <span>{finalPrice.toFixed(2)} {currency}</span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center space-x-3 pt-2">
            <button
              type="button"
              onClick={() => {
                onApply(0);
                onClose();
              }}
              className="flex-1 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold rounded-xl transition-colors"
            >
              Remove Discount
            </button>
            <button
              type="submit"
              className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl shadow-lg shadow-emerald-950/40 flex items-center justify-center space-x-1.5 transition-all"
            >
              <Check className="w-4 h-4" />
              <span>Apply Discount</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
