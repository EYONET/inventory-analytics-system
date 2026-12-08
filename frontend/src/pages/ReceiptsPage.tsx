import React, { useState, useEffect, useCallback } from 'react';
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
  X,
  Loader2,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from 'lucide-react';

interface OrdersMeta {
  total: number;
  page: number;
  limit: number;
  pages: number;
  totalGrossRevenue: number;
}

export const ReceiptsPage: React.FC = () => {
  const { store, user } = useAuth();
  const currency = store?.currency || 'ETB';
  const isStoreAdmin = user?.role === 'STORE_ADMIN' || user?.role === 'SUPER_ADMIN';

  const [orders, setOrders] = useState<SalesOrder[]>([]);
  const [meta, setMeta] = useState<OrdersMeta>({
    total: 0,
    page: 1,
    limit: 25,
    pages: 1,
    totalGrossRevenue: 0,
  });

  // Filters
  const [searchReceipt, setSearchReceipt] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<string>('ALL');
  const [selectedCashierId, setSelectedCashierId] = useState<string>('');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [staffList, setStaffList] = useState<Array<{ id: string; name: string }>>([]);

  const [selectedOrder, setSelectedOrder] = useState<SalesOrder | null>(null);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Void Modal State
  const [voidingOrder, setVoidingOrder] = useState<SalesOrder | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [isSubmittingVoid, setIsSubmittingVoid] = useState(false);
  const [voidError, setVoidError] = useState<string | null>(null);
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showNotice = (type: 'success' | 'error', message: string) => {
    setNotification({ type, message });
    setTimeout(() => setNotification(null), 4000);
  };

  useEffect(() => {
    if (!isStoreAdmin) return;
    api
      .getStaff()
      .then((list) => setStaffList(list.map((s) => ({ id: s.id, name: s.name }))))
      .catch(() => {});
  }, [isStoreAdmin]);

  const loadOrders = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await api.getOrdersPaginated({
        search: searchReceipt.trim() || undefined,
        status: selectedStatus !== 'ALL' ? selectedStatus : undefined,
        paymentMethod: selectedPaymentMethod !== 'ALL' ? selectedPaymentMethod : undefined,
        cashierId: selectedCashierId || undefined,
        from: fromDate || undefined,
        to: toDate || undefined,
        page,
        limit: 25,
      });
      setOrders(res.data);
      if (res.meta) {
        setMeta(res.meta);
      }
    } catch (err: any) {
      showNotice('error', err.message || 'Failed to load orders');
    } finally {
      setIsLoading(false);
    }
  }, [searchReceipt, selectedStatus, selectedPaymentMethod, selectedCashierId, fromDate, toDate, page]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    loadOrders();
  };

  const handleResetFilters = () => {
    setSearchReceipt('');
    setSelectedStatus('ALL');
    setSelectedPaymentMethod('ALL');
    setSelectedCashierId('');
    setFromDate('');
    setToDate('');
    setPage(1);
  };

  const handleViewReceipt = async (orderId: string) => {
    try {
      const full = await api.getOrderReceipt(orderId);
      setSelectedOrder(full);
      setIsReceiptModalOpen(true);
    } catch (err: any) {
      showNotice('error', err.message || 'Failed to load receipt');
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
      showNotice(
        'success',
        `Order #${voidingOrder.receiptNumber} successfully voided. Stock returned to inventory.`,
      );
      setVoidingOrder(null);
      setVoidReason('');
      loadOrders();
    } catch (err: any) {
      setVoidError(err.message || 'Failed to void order');
    } finally {
      setIsSubmittingVoid(false);
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 animate-in fade-in duration-150">
      {/* Notification Banner */}
      {notification && (
        <div
          className={`p-4 border rounded-xl text-xs font-semibold flex items-center justify-between shadow-lg ${
            notification.type === 'success'
              ? 'bg-emerald-950/90 border-emerald-700 text-emerald-200'
              : 'bg-rose-950/90 border-rose-700 text-rose-200'
          }`}
        >
          <div className="flex items-center space-x-2">
            {notification.type === 'success' ? (
              <CheckCircle className="w-4 h-4 text-emerald-400" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-400" />
            )}
            <span>{notification.message}</span>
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
            <h1 className="text-2xl font-black text-white tracking-tight">
              Receipts & Sales Ledger
            </h1>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Filter by date, cashier, or payment method, reprint thermal receipts, or void sales for{' '}
            {store?.name}.
          </p>
        </div>

        {/* Summary Pill */}
        <div className="flex items-center space-x-4 bg-slate-900 border border-slate-800 rounded-2xl px-4 py-2.5 text-xs">
          <div>
            <span className="text-slate-400 block text-[10px] uppercase font-bold">
              Matching Receipts
            </span>
            <span className="font-mono font-bold text-white text-sm">{meta.total}</span>
          </div>
          <span className="text-slate-700">|</span>
          <div>
            <span className="text-slate-400 block text-[10px] uppercase font-bold">
              Filtered Total
            </span>
            <span className="font-mono font-bold text-emerald-400 text-sm">
              {meta.totalGrossRevenue.toFixed(2)} {currency}
            </span>
          </div>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Status Filter */}
          <div className="flex items-center bg-slate-950 border border-slate-800 rounded-xl p-0.5">
            {['ALL', 'COMPLETED', 'VOID'].map((st) => (
              <button
                key={st}
                onClick={() => {
                  setSelectedStatus(st);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  selectedStatus === st
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {st === 'ALL' ? 'All Status' : st}
              </button>
            ))}
          </div>

          {/* Search Bar */}
          <form onSubmit={handleSearchSubmit} className="relative flex-1 min-w-[220px] max-w-xs">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              value={searchReceipt}
              onChange={(e) => {
                setSearchReceipt(e.target.value);
                setPage(1);
              }}
              placeholder="Search receipt # or note..."
              className="w-full bg-slate-950 border border-slate-700 rounded-xl pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
            />
          </form>
        </div>

        {/* Secondary Filters Row: Date From / Date To / Cashier / Payment Method */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2.5 pt-1">
          <div>
            <label className="block text-[10px] font-semibold text-slate-400 uppercase mb-1">
              From Date
            </label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(1);
              }}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="block text-[10px] font-semibold text-slate-400 uppercase mb-1">
              To Date
            </label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(1);
              }}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="block text-[10px] font-semibold text-slate-400 uppercase mb-1">
              Payment Method
            </label>
            <select
              value={selectedPaymentMethod}
              onChange={(e) => {
                setSelectedPaymentMethod(e.target.value);
                setPage(1);
              }}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500"
            >
              <option value="ALL">All Methods</option>
              <option value="CASH">Cash</option>
              <option value="TELEBIRR">Telebirr</option>
              <option value="CBE_BIRR">CBE Birr</option>
              <option value="MPESA">M-Pesa</option>
              <option value="CARD">Card</option>
            </select>
          </div>

          {isStoreAdmin && (
            <div>
              <label className="block text-[10px] font-semibold text-slate-400 uppercase mb-1">
                Cashier / Staff
              </label>
              <select
                value={selectedCashierId}
                onChange={(e) => {
                  setSelectedCashierId(e.target.value);
                  setPage(1);
                }}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500"
              >
                <option value="">All Staff</option>
                {staffList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-end">
            <button
              onClick={handleResetFilters}
              className="w-full py-1.5 px-3 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl transition-colors flex items-center justify-center space-x-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Filters</span>
            </button>
          </div>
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
                <th className="py-3 px-4">PAYMENT</th>
                <th className="py-3 px-4 text-center">ITEMS</th>
                <th className="py-3 px-4 text-right">TOTAL PAID</th>
                <th className="py-3 px-4 text-right">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto text-emerald-400 mb-2" />
                    <span>Loading transactions...</span>
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500">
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
                    <td className="py-3.5 px-4">
                      <div className="flex flex-wrap gap-1">
                        {o.payments?.map((p) => (
                          <span
                            key={p.id}
                            className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-mono text-[10px]"
                          >
                            {p.paymentMethod}
                          </span>
                        ))}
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

        {/* Pagination Controls */}
        <div className="px-4 py-3 border-t border-slate-800 bg-slate-950/60 flex items-center justify-between text-xs text-slate-400">
          <span>
            Showing page <strong className="text-white font-mono">{meta.page}</strong> of{' '}
            <strong className="text-white font-mono">{meta.pages}</strong> ({meta.total} total)
          </span>
          <div className="flex items-center space-x-2">
            <button
              disabled={page <= 1 || isLoading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="flex items-center space-x-1 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 rounded-lg font-semibold transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Prev</span>
            </button>
            <button
              disabled={page >= meta.pages || isLoading}
              onClick={() => setPage((p) => Math.min(meta.pages, p + 1))}
              className="flex items-center space-x-1 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 rounded-lg font-semibold transition-colors"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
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
                <p className="text-xs text-slate-400">
                  Amount: {voidingOrder.grandTotal.toFixed(2)} {currency}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Cancelling this sale will mark the receipt as{' '}
              <span className="text-rose-400 font-bold">VOID</span> and automatically restore all
              items back into store inventory ledger.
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
                  {isSubmittingVoid ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <span>Confirm Void</span>
                  )}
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
