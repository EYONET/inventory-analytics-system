import React, { useState } from 'react';
import { X, PlayCircle, Trash2, Clock, ShoppingBag, Plus, Bookmark } from 'lucide-react';
import { CartItem } from '../types';

export interface HeldCart {
  id: string;
  createdAt: string;
  label: string;
  items: CartItem[];
  orderDiscount: number;
  grandTotal: number;
}

interface HeldCartsModalProps {
  isOpen: boolean;
  onClose: () => void;
  heldCarts: HeldCart[];
  onRecall: (cart: HeldCart) => void;
  onDelete: (cartId: string) => void;
  onHoldCurrent: (label: string) => void;
  hasCurrentItems: boolean;
  currentGrandTotal: number;
  currency: string;
}

export const HeldCartsModal: React.FC<HeldCartsModalProps> = ({
  isOpen,
  onClose,
  heldCarts,
  onRecall,
  onDelete,
  onHoldCurrent,
  hasCurrentItems,
  currentGrandTotal,
  currency,
}) => {
  const [newHoldLabel, setNewHoldLabel] = useState('');
  const [isHolding, setIsHolding] = useState(false);

  if (!isOpen) return null;

  const handleParkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newHoldLabel.trim() || `Customer Hold #${heldCarts.length + 1}`;
    onHoldCurrent(label);
    setNewHoldLabel('');
    setIsHolding(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <div>
            <h3 className="text-base font-bold text-white flex items-center space-x-2">
              <Bookmark className="w-5 h-5 text-amber-400" />
              <span>Held & Parked Sales</span>
              <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-amber-500/20 text-amber-300">
                {heldCarts.length} Active
              </span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Temporarily store an active cart to serve the next customer, then recall anytime.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-4">
          {/* Park Current Cart Section */}
          {hasCurrentItems && (
            <div className="p-4 bg-slate-950 rounded-xl border border-amber-500/30 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
                    Park Current Active Sale
                  </h4>
                  <p className="text-xs text-slate-400">
                    Grand Total: <span className="font-mono font-bold text-white">{currentGrandTotal.toFixed(2)} {currency}</span>
                  </p>
                </div>
                {!isHolding && (
                  <button
                    onClick={() => setIsHolding(true)}
                    className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-lg transition-colors flex items-center space-x-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Park This Sale</span>
                  </button>
                )}
              </div>

              {isHolding && (
                <form onSubmit={handleParkSubmit} className="pt-2 flex items-center space-x-2">
                  <input
                    type="text"
                    autoFocus
                    value={newHoldLabel}
                    onChange={(e) => setNewHoldLabel(e.target.value)}
                    placeholder="Reference label (e.g. Guy with blue shirt, Table 3)..."
                    className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="submit"
                    className="px-3 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-lg transition-colors"
                  >
                    Save Hold
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsHolding(false)}
                    className="px-2 py-2 text-slate-400 hover:text-white text-xs"
                  >
                    Cancel
                  </button>
                </form>
              )}
            </div>
          )}

          {/* List of Held Carts */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Parked Orders Waiting Recall:
            </h4>

            {heldCarts.length === 0 ? (
              <div className="p-8 text-center text-slate-500 flex flex-col items-center justify-center space-y-2 bg-slate-950/40 rounded-xl border border-slate-800">
                <ShoppingBag className="w-8 h-8 text-slate-700" />
                <p className="text-xs font-medium">No sales are currently parked on hold.</p>
              </div>
            ) : (
              heldCarts.map((cart) => (
                <div
                  key={cart.id}
                  className="p-3.5 bg-slate-950 rounded-xl border border-slate-800 hover:border-slate-700 transition-all flex items-center justify-between space-x-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2">
                      <span className="font-bold text-sm text-white">{cart.label}</span>
                      <span className="text-[10px] font-mono text-slate-400 bg-slate-800 px-1.5 py-0.5 rounded flex items-center">
                        <Clock className="w-3 h-3 mr-1 text-slate-500" />
                        {new Date(cart.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">
                      {cart.items.length} item{cart.items.length !== 1 ? 's' : ''} •{' '}
                      <span className="font-mono font-bold text-emerald-400">
                        {cart.grandTotal.toFixed(2)} {currency}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center space-x-2 shrink-0">
                    <button
                      onClick={() => onDelete(cart.id)}
                      title="Discard parked sale"
                      className="p-2 text-slate-500 hover:text-rose-400 hover:bg-slate-900 rounded-lg transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => onRecall(cart)}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-lg transition-colors flex items-center space-x-1 shadow-md shadow-emerald-950/30"
                    >
                      <PlayCircle className="w-4 h-4" />
                      <span>Resume Sale</span>
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
