import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { SalesOrder } from '../types';
import { ThermalReceiptModal } from '../components/ThermalReceiptModal';
import {
  Receipt,
  Search,
  Printer,
  Calendar,
  User as UserIcon,
  Ban,
  AlertTriangle,
  CheckCircle,
  Filter,
  X,
  Loader2,
} from 'lucide-react';

export const ReceiptsPage: React.FC = () => {
  const { store, user } = useAuth();
  const currency = store?.currency || 'ETB';
  const isStoreAdmin = user?.role === 'STORE_ADMIN' || user?.role === 'SUPER_ADMIN';

  const [orders, setOrders] = useState<SalesOrder[]>([]);
  const [searchReceipt, setSearchReceipt] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [selectedOrder, setSelectedOrder] = useState<SalesOrder | null>(null);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Void Modal State
  const [voidingOrder, setVoidingOrder] = useState<SalesOrder | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [isSubmittingVoid, setIsSubmittingVoid] = useState(false);
  const [voidError, setVoidError] = useState<string | null>(null);
  const [notification, setNotification] = useState<string | null>(null);

  const loadOrders = async () => {
    setIsLoading(true);
    try {
      const data = await api.getOrders({
        search: searchReceipt || undefined,
        status: selectedStatus !== 'ALL' ? selectedStatus : undefined,
        limit: 50,
      });
      setOrders(data);
    } catch (err: any) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, [selectedStatus]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    loadOrders();
  };

  const handleViewReceipt = async (orderId: string) => {
    try {
      const full = await api.getOrderReceipt(orderId);
      setSelectedOrder(full);
      setIsReceiptModalOpen(true);
    } catch (err: any) {
      alert(err.message || 'Failed to load receipt');
    }
  };

  const handleConfirmVoid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidingOrder) return;
    if (!voidReason.trim()) {
      setVoidError('Please provide a reason for cancelling this sale.');
      return;
    }

    setIsSubmittingVoid(true);
    setVoidError(null);
    try {
      await api.voidOrder(voidingOrder.id, voidReason);
      setNotification(`Order #${voidingOrder.receiptNumber} successfully voided. Stock returned to inventory.`);
      setVoidingOrder(null);
      setVoidReason('');
      loadOrders();
      setTimeout(() => setNotification(null), 4000);
    } catch (err: any) {
      setVoidError(err.message || 'Failed to void order');
    } finally {
      setIsSubmittingVoid(false);
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Notification Toast */}
      {notification && (
        <div className="p-4 bg-emerald-950/90 border border-emerald-700 text-emerald-200 rounded-xl text-xs font-semibold flex items-center justify-between shadow-lg">
          <div className="flex items-center space-x-2">
            <CheckCircle className="w-4 h-4 text-emerald-400" />
            <span>{notification}</span>
          </div>
          <button onClick={() => setNotification(null)} className="text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-emerald-400">
            <Receipt className="w-6 h-6" />
            <h1 className="text-2xl font-bold text-white tracking-tight">Receipts & Sales Ledger</h1>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Browse, reprint, or void transactions for {store?.name}.
          </p>
        </div>

        <div className="flex items-center space-x-3">
          {/* Status Filter */}
          <div className="flex items-center bg-slate-800 border border-slate-700 rounded-xl p-0.5">
            {['ALL', 'COMPLETED', 'VOID'].map((st) => (
              <button
                key={st}
                onClick={() => setSelectedStatus(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  selectedStatus === st
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {st === 'ALL' ? 'All' : st}
              </button>
            ))}
          </div>

          {/* Search Bar */}
          <form onSubmit={handleSearch} className="relative w-full sm:w-64">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              value={searchReceipt}
              onChange={(e) => setSearchReceipt(e.target.value)}
              placeholder="Search receipt #..."
              className="w-full bg-slate-800 border border-slate-700 rounded-xl pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
            />
          </form>
        </div>
      </div>

      {/* Receipts Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-800/80 text-slate-400 font-semibold border-b border-slate-700">
              <tr>
                <th className="py-3 px-4">RECEIPT #</th>
                <th className="py-3 px-4">STATUS</th>
                <th className="py-3 px-4">DATE & TIME</th>
                <th className="py-3 px-4">CASHIER</th>
                <th className="py-3 px-4 text-center">ITEMS</th>
                <th className="py-3 px-4 text-right">TOTAL PAID</th>
                <th className="py-3 px-4 text-right">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto text-emerald-400 mb-2" />
                    <span>Loading transactions...</span>
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    No transactions found for the selected criteria.
                  </td>
                </tr>
              ) : (
                orders.map((o) => (
                  <tr key={o.id} className="hover:bg-slate-800/40 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-bold text-white">
                      {o.receiptNumber}
                    </td>
                    <td className="py-3.5 px-4">
                      {o.status === 'COMPLETED' ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                          COMPLETED
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30">
                          VOID
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-slate-300">
                      <div className="flex items-center space-x-1.5">
                        <Calendar className="w-3.5 h-3.5 text-slate-500" />
                        <span>{new Date(o.createdAt).toLocaleString()}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-300">
                      <div className="flex items-center space-x-1.5">
                        <UserIcon className="w-3.5 h-3.5 text-slate-500" />
                        <span>{o.cashier?.name || 'Staff'}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-center font-mono text-slate-300">
                      {o.items?.reduce((sum, it) => sum + it.quantity, 0) || 0} pcs
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-bold text-emerald-400">
                      {o.grandTotal.toFixed(2)} {currency}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end space-x-2">
                        <button
                          onClick={() => handleViewReceipt(o.id)}
                          className="flex items-center space-x-1 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold transition-colors"
                        >
                          <Printer className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Receipt</span>
                        </button>

                        {/* Void button for Store Admins */}
                        {isStoreAdmin && o.status === 'COMPLETED' && (
                          <button
                            onClick={() => {
                              setVoidingOrder(o);
                              setVoidReason('');
                              setVoidError(null);
                            }}
                            title="Cancel/Void this sale"
                            className="flex items-center space-x-1 px-2.5 py-1.5 bg-rose-950/60 hover:bg-rose-900 border border-rose-800/80 text-rose-200 rounded-lg text-xs font-semibold transition-colors"
                          >
                            <Ban className="w-3.5 h-3.5 text-rose-400" />
                            <span>Void</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Void Confirmation Modal */}
      {voidingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl">
            <div className="flex items-center space-x-3 text-rose-400">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <div>
                <h3 className="font-bold text-base text-white">Void Order #{voidingOrder.receiptNumber}?</h3>
                <p className="text-xs text-slate-400">Amount: {voidingOrder.grandTotal.toFixed(2)} {currency}</p>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Cancelling this sale will mark the receipt as <span className="text-rose-400 font-bold">VOID</span> and automatically restore all items back into store inventory ledger.
            </p>

            {voidError && (
              <div className="p-3 bg-rose-950/80 border border-rose-800 rounded-xl text-rose-300 text-xs">
                {voidError}
              </div>
            )}

            <form onSubmit={handleConfirmVoid} className="space-y-4 pt-1">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Reason for Cancellation *
                </label>
                <input
                  type="text"
                  autoFocus
                  required
                  value={voidReason}
                  onChange={(e) => setVoidReason(e.target.value)}
                  placeholder="e.g. Customer returned items, entered wrong amount, test sale..."
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2">
                <button
                  type="button"
                  disabled={isSubmittingVoid}
                  onClick={() => setVoidingOrder(null)}
                  className="py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingVoid}
                  className="py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs rounded-xl shadow-md transition-colors flex items-center justify-center space-x-1"
                >
                  {isSubmittingVoid ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Confirm Void</span>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Thermal Receipt Modal */}
      <ThermalReceiptModal
        isOpen={isReceiptModalOpen}
        onClose={() => setIsReceiptModalOpen(false)}
        order={selectedOrder}
      />
    </div>
  );
};
