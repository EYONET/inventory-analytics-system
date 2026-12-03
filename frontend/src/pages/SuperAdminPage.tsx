import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';
import { PlatformStats } from '../types';
import {
  ShieldCheck,
  Building2,
  Search,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  X,
  Loader2,
  Eye,
  CreditCard,
  Ban,
  Play,
  Calendar,
  Users,
  Package,
  ShoppingBag,
  BarChart3,
  History,
  FileText,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';

const PLAN_PRESETS = [
  { months: 1, days: 30, label: '1 Month', amount: 800 },
  { months: 3, days: 90, label: '3 Months', amount: 2400 },
  { months: 6, days: 180, label: '6 Months', amount: 4500 },
  { months: 12, days: 365, label: '1 Year', amount: 8500 },
];

export const SuperAdminPage: React.FC = () => {
  const [stats, setStats] = useState<PlatformStats | null>(null);
  const [revenueTrends, setRevenueTrends] = useState<any[]>([]);
  const [tenants, setTenants] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Toast state
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Activation Modal State
  const [activatingTenant, setActivatingTenant] = useState<any | null>(null);
  const [planDays, setPlanDays] = useState<number>(30);
  const [amountPaid, setAmountPaid] = useState<string>('800');
  const [paymentMethod, setPaymentMethod] = useState<'TELEBIRR' | 'CBE_BIRR' | 'MPESA' | 'CASH'>('TELEBIRR');
  const [paymentReference, setPaymentReference] = useState<string>('');
  const [activationNotes, setActivationNotes] = useState<string>('');
  const [isSubmittingActivation, setIsSubmittingActivation] = useState(false);

  // Suspend / Reactivate Modal State
  const [statusTargetTenant, setStatusTargetTenant] = useState<any | null>(null);
  const [statusReason, setStatusReason] = useState<string>('');
  const [isSubmittingStatus, setIsSubmittingStatus] = useState(false);

  // Drill-down Detail Modal State
  const [detailTenant, setDetailTenant] = useState<any | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 3500);
  }, []);

  const loadData = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const [statsData, trendsData, tenantsData] = await Promise.all([
        api.getPlatformStats(),
        api.getPlatformRevenueTrends(6),
        api.getAllTenants({ search, status: statusFilter }),
      ]);
      setStats(statsData);
      setRevenueTrends(trendsData);
      setTenants(tenantsData);
    } catch (err: any) {
      showToast('error', err.message || 'Failed to load platform telemetry');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [search, statusFilter, showToast]);

  useEffect(() => {
    loadData();
  }, [statusFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadData();
  };

  const handleOpenActivate = (store: any) => {
    setActivatingTenant(store);
    setPlanDays(30);
    setAmountPaid('800');
    setPaymentMethod('TELEBIRR');
    setPaymentReference('');
    setActivationNotes('');
  };

  const handleSelectPlanPreset = (preset: { days: number; amount: number }) => {
    setPlanDays(preset.days);
    setAmountPaid(String(preset.amount));
  };

  const getNewExpiryPreview = (store: any, daysToAdd: number): string => {
    const now = new Date();
    const currentExpiry = store?.subscriptionExpiresAt ? new Date(store.subscriptionExpiresAt) : null;
    const base = currentExpiry && currentExpiry > now ? currentExpiry : now;
    const next = new Date(base);
    next.setDate(next.getDate() + (daysToAdd || 30));
    return next.toLocaleDateString();
  };

  const handleActivateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activatingTenant) return;
    setIsSubmittingActivation(true);
    try {
      await api.activateTenant(activatingTenant.id, {
        days: planDays,
        amountPaid: parseFloat(amountPaid) || 800,
        paymentMethod,
        paymentReference: paymentReference.trim() || undefined,
        notes: activationNotes.trim() || undefined,
      });
      showToast('success', `Activated "${activatingTenant.name}" for ${planDays} days.`);
      setActivatingTenant(null);
      loadData();
    } catch (err: any) {
      showToast('error', err.message || 'Activation failed');
    } finally {
      setIsSubmittingActivation(false);
    }
  };

  const handleToggleStatusSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusTargetTenant) return;
    setIsSubmittingStatus(true);
    try {
      const actionLabel = statusTargetTenant.status === 'ACTIVE' ? 'suspended' : 'reactivated';
      await api.toggleTenantStatus(statusTargetTenant.id, statusReason.trim() || undefined);
      showToast('success', `Store "${statusTargetTenant.name}" has been ${actionLabel}.`);
      setStatusTargetTenant(null);
      setStatusReason('');
      loadData();
    } catch (err: any) {
      showToast('error', err.message || 'Failed to update store status');
    } finally {
      setIsSubmittingStatus(false);
    }
  };

  const handleOpenDetail = async (storeId: string) => {
    setIsLoadingDetail(true);
    setDetailTenant({ id: storeId, loading: true });
    try {
      const details = await api.getTenantDetails(storeId);
      setDetailTenant(details);
    } catch (err: any) {
      showToast('error', err.message || 'Failed to fetch store details');
      setDetailTenant(null);
    } finally {
      setIsLoadingDetail(false);
    }
  };

  if (isLoading && !stats) {
    return (
      <div className="p-8 text-center text-slate-400 flex items-center justify-center min-h-[60vh]">
        <Loader2 className="animate-spin h-8 w-8 text-purple-500 mr-3" />
        <span>Loading Platform Telemetry...</span>
      </div>
    );
  }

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
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-purple-400">
            <ShieldCheck className="w-6 h-6" />
            <h1 className="text-2xl font-black text-white tracking-tight">
              Super Admin Platform Hub
            </h1>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Global multi-tenant oversight, subscription billing, and GMV telemetry across Ethiopia.
          </p>
        </div>

        <button
          onClick={loadData}
          disabled={isRefreshing}
          className="flex items-center space-x-1.5 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 rounded-xl border border-slate-700 transition-colors self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-purple-400 ${isRefreshing ? 'animate-spin' : ''}`} />
          <span>Refresh Telemetry</span>
        </button>
      </div>

      {/* Platform KPIs */}
      {stats && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-5 bg-slate-900 border border-slate-800 rounded-2xl shadow-sm">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Total Store Tenants
            </span>
            <div className="text-3xl font-black font-mono text-white mt-2">
              {stats.totalStores}
            </div>
            <div className="text-xs text-slate-400 mt-2 flex items-center gap-2">
              <span className="text-emerald-400 font-bold">{stats.activeStores} active</span>
              <span>•</span>
              <span className="text-amber-400 font-bold">{stats.trialStores} trial</span>
              <span>•</span>
              <span className="text-rose-400 font-bold">{stats.suspendedStores} suspended</span>
            </div>
          </div>

          <div className="p-5 bg-slate-900 border border-slate-800 rounded-2xl shadow-sm">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Subscription Revenue
            </span>
            <div className="text-3xl font-black font-mono text-emerald-400 mt-2">
              {stats.subscriptionRevenueETB.toFixed(2)}{' '}
              <span className="text-xs font-sans text-slate-400">ETB</span>
            </div>
            <div className="text-xs text-slate-400 mt-2">
              Verified via Telebirr / CBE Birr / M-Pesa
            </div>
          </div>

          <div className="p-5 bg-slate-900 border border-slate-800 rounded-2xl shadow-sm">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Platform GMV (Completed)
            </span>
            <div className="text-3xl font-black font-mono text-purple-400 mt-2">
              {stats.platformGMV.toFixed(2)}{' '}
              <span className="text-xs font-sans text-slate-400">ETB</span>
            </div>
            <div className="text-xs text-slate-400 mt-2">
              Total completed retail sales across tenants
            </div>
          </div>

          <div className="p-5 bg-slate-900 border border-slate-800 rounded-2xl shadow-sm">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Active POS Cashiers
            </span>
            <div className="text-3xl font-black font-mono text-teal-400 mt-2">
              {stats.totalCashiers}
            </div>
            <div className="text-xs text-slate-400 mt-2">
              {stats.totalOrdersProcessed} completed receipts
            </div>
          </div>
        </div>
      )}

      {/* Platform MRR & Subscription Chart */}
      <div className="p-5 bg-slate-900 border border-slate-800 rounded-3xl space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <BarChart3 className="w-5 h-5 text-purple-400" />
            <h3 className="font-bold text-sm text-white">
              Monthly Subscription Revenue & Platform GMV (Last 6 Months)
            </h3>
          </div>
          <span className="text-[11px] font-mono text-slate-400">ETB Currency</span>
        </div>

        <div className="h-64 w-full pt-2">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={revenueTrends} margin={{ top: 10, right: 15, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.35} />
              <XAxis dataKey="label" stroke="#94a3b8" fontSize={11} />
              <YAxis stroke="#64748b" fontSize={11} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  borderColor: '#334155',
                  borderRadius: '0.75rem',
                  fontSize: '12px',
                  fontFamily: 'monospace',
                }}
                formatter={(val: any, name: any) => [`${parseFloat(val).toFixed(2)} ETB`, name]}
              />
              <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
              <Bar
                dataKey="subscriptionRevenue"
                name="Subscription Fees (MRR)"
                fill="#10b981"
                radius={[6, 6, 0, 0]}
              />
              <Bar
                dataKey="gmv"
                name="Store GMV"
                fill="#a855f7"
                radius={[6, 6, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Tenant Directory Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-sm">
        {/* Table Filter Header */}
        <div className="p-4 border-b border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
          <form onSubmit={handleSearchSubmit} className="relative w-full sm:w-80">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search store name, phone, slug..."
              className="w-full bg-slate-800 border border-slate-700 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-purple-500"
            />
          </form>

          <div className="flex items-center space-x-2 text-xs">
            {['ALL', 'ACTIVE', 'TRIAL', 'SUSPENDED'].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                  statusFilter === st
                    ? 'bg-purple-600 text-white'
                    : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {/* Tenants List */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-800/80 text-slate-400 font-semibold border-b border-slate-700">
              <tr>
                <th className="py-3 px-4">STORE NAME</th>
                <th className="py-3 px-4">LOCATION / PHONE</th>
                <th className="py-3 px-4">STATUS</th>
                <th className="py-3 px-4 text-center">METRICS</th>
                <th className="py-3 px-4">EXPIRES / LAST PAYMENT</th>
                <th className="py-3 px-4 text-right">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {tenants.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    No matching stores found.
                  </td>
                </tr>
              ) : (
                tenants.map((store) => {
                  const lastSub = store.subscriptions?.[0];
                  return (
                    <tr key={store.id} className="hover:bg-slate-800/40 transition-colors">
                      <td className="py-3.5 px-4">
                        <button
                          onClick={() => handleOpenDetail(store.id)}
                          className="text-left group"
                        >
                          <div className="font-bold text-white group-hover:text-purple-400 transition-colors text-sm flex items-center space-x-1.5">
                            <Building2 className="w-4 h-4 text-emerald-400 shrink-0" />
                            <span>{store.name}</span>
                          </div>
                          <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                            {store.slug}
                          </div>
                        </button>
                      </td>
                      <td className="py-3.5 px-4 text-slate-300">
                        <div>{store.address || 'Addis Ababa'}</div>
                        <div className="text-slate-400 font-mono text-[11px]">
                          {store.phone || '—'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-bold text-[11px] ${
                            store.status === 'ACTIVE'
                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                              : store.status === 'TRIAL'
                              ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                              : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                          }`}
                        >
                          {store.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-center text-slate-300 font-mono">
                        <span>{store._count?.users || 0} staff</span>
                        <span className="mx-1.5 text-slate-600">•</span>
                        <span>{store._count?.products || 0} items</span>
                        <span className="mx-1.5 text-slate-600">•</span>
                        <span>{store._count?.salesOrders || 0} sales</span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-300 font-mono text-[11px]">
                        <div>
                          {store.subscriptionExpiresAt
                            ? new Date(store.subscriptionExpiresAt).toLocaleDateString()
                            : store.trialEndsAt
                            ? `Trial until ${new Date(store.trialEndsAt).toLocaleDateString()}`
                            : '—'}
                        </div>
                        {lastSub && (
                          <div className="text-[10px] text-emerald-400/90 mt-0.5">
                            Last: {lastSub.amount} ETB ({lastSub.paymentMethod}
                            {lastSub.paymentReference ? ` #${lastSub.paymentReference}` : ''})
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end space-x-1.5">
                          <button
                            onClick={() => handleOpenDetail(store.id)}
                            title="Inspect store details"
                            className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-lg transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          <button
                            onClick={() => handleOpenActivate(store)}
                            className="flex items-center space-x-1 px-2.5 py-1 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 border border-emerald-500/30 rounded-lg text-xs font-semibold transition-colors"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                            <span>Approve / Extend</span>
                          </button>

                          <button
                            onClick={() => {
                              setStatusTargetTenant(store);
                              setStatusReason('');
                            }}
                            className={`flex items-center space-x-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                              store.status === 'ACTIVE'
                                ? 'bg-rose-500/20 hover:bg-rose-500/30 text-rose-400 border border-rose-500/30'
                                : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                            }`}
                          >
                            {store.status === 'ACTIVE' ? (
                              <>
                                <Ban className="w-3.5 h-3.5" />
                                <span>Suspend</span>
                              </>
                            ) : (
                              <>
                                <Play className="w-3.5 h-3.5" />
                                <span>Reactivate</span>
                              </>
                            )}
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

      {/* Subscription Activation / Payment Verification Modal */}
      {activatingTenant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl w-full max-w-lg p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="font-bold text-base text-white flex items-center space-x-2">
                  <CreditCard className="w-5 h-5 text-emerald-400" />
                  <span>Verify Payment & Activate Store</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Tenant: <span className="font-bold text-white">{activatingTenant.name}</span>
                </p>
              </div>
              <button
                onClick={() => setActivatingTenant(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleActivateSubmit} className="space-y-4">
              {/* Plan Duration Presets */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-2">
                  Subscription Plan Duration
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {PLAN_PRESETS.map((preset) => (
                    <button
                      key={preset.days}
                      type="button"
                      onClick={() => handleSelectPlanPreset(preset)}
                      className={`p-2.5 rounded-xl border text-center transition-all ${
                        planDays === preset.days
                          ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
                          : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <div className="text-xs font-bold">{preset.label}</div>
                      <div className="text-[11px] font-mono text-emerald-400 mt-0.5">
                        {preset.amount} ETB
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Payment Method
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e: any) => setPaymentMethod(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="TELEBIRR">Telebirr</option>
                    <option value="CBE_BIRR">CBE Birr</option>
                    <option value="MPESA">Safaricom M-Pesa</option>
                    <option value="CASH">Cash / Bank Deposit</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Amount Paid (ETB) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    min="1"
                    value={amountPaid}
                    onChange={(e) => setAmountPaid(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Transaction Confirmation Code
                  </label>
                  <input
                    type="text"
                    value={paymentReference}
                    onChange={(e) => setPaymentReference(e.target.value)}
                    placeholder="e.g. TXN-TB902184"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Custom Days
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={planDays}
                    onChange={(e) => setPlanDays(parseInt(e.target.value, 10) || 30)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Admin Verification Notes
                </label>
                <input
                  type="text"
                  value={activationNotes}
                  onChange={(e) => setActivationNotes(e.target.value)}
                  placeholder="Optional billing or receipt note"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              {/* Expiry Preview */}
              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 flex items-center justify-between text-xs">
                <span className="text-slate-400 flex items-center space-x-1.5">
                  <Calendar className="w-4 h-4 text-emerald-400" />
                  <span>New Subscription Expiration:</span>
                </span>
                <span className="font-mono font-bold text-emerald-400">
                  {getNewExpiryPreview(activatingTenant, planDays)}
                </span>
              </div>

              <div className="flex justify-end space-x-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  disabled={isSubmittingActivation}
                  onClick={() => setActivatingTenant(null)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingActivation}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl shadow-md flex items-center space-x-1.5"
                >
                  {isSubmittingActivation && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Confirm & Activate Store</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Suspend / Reactivate Confirmation Modal */}
      {statusTargetTenant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl w-full max-w-md p-6 space-y-4 shadow-2xl">
            <div className="flex items-center space-x-3">
              {statusTargetTenant.status === 'ACTIVE' ? (
                <Ban className="w-6 h-6 text-rose-400 shrink-0" />
              ) : (
                <Play className="w-6 h-6 text-emerald-400 shrink-0" />
              )}
              <div>
                <h3 className="font-bold text-base text-white">
                  {statusTargetTenant.status === 'ACTIVE'
                    ? `Suspend "${statusTargetTenant.name}"?`
                    : `Reactivate "${statusTargetTenant.name}"?`}
                </h3>
                <p className="text-xs text-slate-400">
                  {statusTargetTenant.status === 'ACTIVE'
                    ? 'Suspended stores cannot log in until reactivated.'
                    : 'Restores full POS & back-office access for this store.'}
                </p>
              </div>
            </div>

            <form onSubmit={handleToggleStatusSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Reason (Logged to Platform Audit Trail)
                </label>
                <input
                  type="text"
                  autoFocus
                  value={statusReason}
                  onChange={(e) => setStatusReason(e.target.value)}
                  placeholder={
                    statusTargetTenant.status === 'ACTIVE'
                      ? 'e.g. Overdue subscription invoice, policy violation...'
                      : 'e.g. Payment verified, issue resolved...'
                  }
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  disabled={isSubmittingStatus}
                  onClick={() => setStatusTargetTenant(null)}
                  className="py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingStatus}
                  className={`py-2.5 font-bold text-xs rounded-xl text-white flex items-center justify-center space-x-1 ${
                    statusTargetTenant.status === 'ACTIVE'
                      ? 'bg-rose-600 hover:bg-rose-500'
                      : 'bg-emerald-600 hover:bg-emerald-500'
                  }`}
                >
                  {isSubmittingStatus && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {statusTargetTenant.status === 'ACTIVE' ? 'Confirm Suspend' : 'Confirm Reactivate'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Store Detail Drill-Down Modal */}
      {detailTenant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl w-full max-w-4xl overflow-hidden shadow-2xl flex flex-col max-h-[88vh]">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
              <div className="flex items-center space-x-2.5">
                <Building2 className="w-5 h-5 text-purple-400" />
                <div>
                  <h3 className="font-bold text-base text-white">
                    {detailTenant.loading ? 'Loading Store Details...' : detailTenant.name}
                  </h3>
                  {!detailTenant.loading && (
                    <p className="text-xs text-slate-400 font-mono">
                      {detailTenant.slug} • {detailTenant.address || 'Addis Ababa'} •{' '}
                      {detailTenant.phone || 'No phone'}
                    </p>
                  )}
                </div>
              </div>
              <button
                onClick={() => setDetailTenant(null)}
                className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6">
              {isLoadingDetail || detailTenant.loading ? (
                <div className="py-12 flex flex-col items-center justify-center text-slate-400 space-y-2">
                  <Loader2 className="w-8 h-8 animate-spin text-purple-400" />
                  <span className="text-xs">Fetching tenant analytics & billing history...</span>
                </div>
              ) : (
                <>
                  {/* Tenant Quick Metrics */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3.5 bg-slate-950 rounded-2xl border border-slate-800">
                      <span className="text-[10px] uppercase font-bold text-slate-400 flex items-center space-x-1">
                        <ShoppingBag className="w-3 h-3 text-purple-400" />
                        <span>Completed GMV</span>
                      </span>
                      <div className="text-lg font-black font-mono text-purple-400 mt-1">
                        {(detailTenant.completedGMV || 0).toFixed(2)} {detailTenant.currency}
                      </div>
                    </div>
                    <div className="p-3.5 bg-slate-950 rounded-2xl border border-slate-800">
                      <span className="text-[10px] uppercase font-bold text-slate-400 flex items-center space-x-1">
                        <FileText className="w-3 h-3 text-emerald-400" />
                        <span>Completed Orders</span>
                      </span>
                      <div className="text-lg font-black font-mono text-white mt-1">
                        {detailTenant.completedOrdersCount || 0}
                      </div>
                    </div>
                    <div className="p-3.5 bg-slate-950 rounded-2xl border border-slate-800">
                      <span className="text-[10px] uppercase font-bold text-slate-400 flex items-center space-x-1">
                        <Package className="w-3 h-3 text-cyan-400" />
                        <span>Catalog Size</span>
                      </span>
                      <div className="text-lg font-black font-mono text-white mt-1">
                        {detailTenant._count?.products || 0} SKUs
                      </div>
                    </div>
                    <div className="p-3.5 bg-slate-950 rounded-2xl border border-slate-800">
                      <span className="text-[10px] uppercase font-bold text-slate-400 flex items-center space-x-1">
                        <Users className="w-3 h-3 text-amber-400" />
                        <span>Team Accounts</span>
                      </span>
                      <div className="text-lg font-black font-mono text-white mt-1">
                        {detailTenant._count?.users || 0} users
                      </div>
                    </div>
                  </div>

                  {/* Staff Roster */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center space-x-1.5">
                      <Users className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Store Team ({detailTenant.users?.length || 0})</span>
                    </h4>
                    <div className="bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-800/60 text-slate-400 text-[10px] uppercase">
                          <tr>
                            <th className="py-2 px-3">Name</th>
                            <th className="py-2 px-3">Email</th>
                            <th className="py-2 px-3">Role</th>
                            <th className="py-2 px-3 text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800">
                          {detailTenant.users?.map((u: any) => (
                            <tr key={u.id}>
                              <td className="py-2 px-3 font-semibold text-white">{u.name}</td>
                              <td className="py-2 px-3 font-mono text-slate-400">{u.email}</td>
                              <td className="py-2 px-3 font-mono text-purple-300">{u.role}</td>
                              <td className="py-2 px-3 text-right">
                                <span
                                  className={`text-[10px] font-bold ${
                                    u.isActive ? 'text-emerald-400' : 'text-rose-400'
                                  }`}
                                >
                                  {u.isActive ? 'Active' : 'Inactive'}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Subscription Billing History */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center space-x-1.5">
                      <CreditCard className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Subscription Payment History</span>
                    </h4>
                    {detailTenant.subscriptions?.length === 0 ? (
                      <p className="text-xs text-slate-500 bg-slate-950 p-4 rounded-2xl border border-slate-800">
                        No verified subscription payments logged yet.
                      </p>
                    ) : (
                      <div className="bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-800/60 text-slate-400 text-[10px] uppercase">
                            <tr>
                              <th className="py-2 px-3">Date</th>
                              <th className="py-2 px-3">Method</th>
                              <th className="py-2 px-3">Reference</th>
                              <th className="py-2 px-3">Period</th>
                              <th className="py-2 px-3 text-right">Amount</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800 font-mono text-[11px]">
                            {detailTenant.subscriptions?.map((sub: any) => (
                              <tr key={sub.id}>
                                <td className="py-2 px-3 text-slate-300">
                                  {new Date(sub.createdAt).toLocaleDateString()}
                                </td>
                                <td className="py-2 px-3 text-emerald-300">{sub.paymentMethod}</td>
                                <td className="py-2 px-3 text-slate-400">
                                  {sub.paymentReference || '—'}
                                </td>
                                <td className="py-2 px-3 text-slate-400">
                                  {sub.periodStart && sub.periodEnd
                                    ? `${new Date(sub.periodStart).toLocaleDateString()} → ${new Date(
                                        sub.periodEnd,
                                      ).toLocaleDateString()}`
                                    : sub.billingCycle}
                                </td>
                                <td className="py-2 px-3 text-right font-bold text-emerald-400">
                                  {sub.amount.toFixed(2)} ETB
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Audit Trail */}
                  {detailTenant.auditLogs?.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center space-x-1.5">
                        <History className="w-3.5 h-3.5 text-purple-400" />
                        <span>Platform Audit Trail</span>
                      </h4>
                      <div className="bg-slate-950 border border-slate-800 rounded-2xl p-3 space-y-2 max-h-44 overflow-y-auto">
                        {detailTenant.auditLogs.map((log: any) => (
                          <div
                            key={log.id}
                            className="flex items-center justify-between text-[11px] border-b border-slate-800/60 last:border-0 pb-1.5 last:pb-0"
                          >
                            <div>
                              <span className="font-mono font-bold text-purple-300">{log.action}</span>
                              <span className="text-slate-400 ml-2">
                                by {log.user?.name || 'System'}
                              </span>
                            </div>
                            <span className="font-mono text-slate-500">
                              {new Date(log.createdAt).toLocaleString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
