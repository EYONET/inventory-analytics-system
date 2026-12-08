import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { DashboardKPIs, Product } from '../types';
import {
  DollarSign,
  TrendingUp,
  Package,
  AlertTriangle,
  Clock,
  Plus,
  Users,
  Download,
  Calendar,
  Layers,
  ArrowUpRight,
  ShieldAlert,
  Loader2,
  BarChart3,
  RefreshCw,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';

export const AdminDashboardPage: React.FC = () => {
  const { store } = useAuth();
  const currency = store?.currency || 'ETB';

  const [selectedDays, setSelectedDays] = useState<number>(7);
  const [useCustomRange, setUseCustomRange] = useState<boolean>(false);
  const [customFrom, setCustomFrom] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 13);
    return d.toISOString().slice(0, 10);
  });
  const [customTo, setCustomTo] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [kpis, setKpis] = useState<DashboardKPIs | null>(null);
  const [trends, setTrends] = useState<any[]>([]);
  const [topProducts, setTopProducts] = useState<any[]>([]);
  const [lowStock, setLowStock] = useState<Product[]>([]);
  const [deadStock, setDeadStock] = useState<Product[]>([]);
  const [staff, setStaff] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Quick Restock Modal state
  const [restockProduct, setRestockProduct] = useState<Product | null>(null);
  const [restockQty, setRestockQty] = useState('20');
  const [restockCost, setRestockCost] = useState('');
  const [isSubmittingRestock, setIsSubmittingRestock] = useState(false);

  const loadDashboardData = async (days = selectedDays) => {
    setIsRefreshing(true);
    try {
      const range = useCustomRange && customFrom && customTo ? { from: customFrom, to: customTo } : undefined;
      const [kpisData, trendsData, topProductsData, lowStockData, deadStockData, staffData] =
        await Promise.all([
          api.getDashboardKPIs(days === 1 ? 1 : days, range),
          api.getSalesTrends(days === 1 ? 7 : days, range),
          api.getTopProducts(days === 1 ? 7 : days, 8, range),
          api.getLowStockItems(),
          api.getDeadStockItems(30),
          api.getStaffPerformance(range ? range : { days: days === 1 ? 30 : days }),
        ]);
      setKpis(kpisData);
      setTrends(trendsData);
      setTopProducts(topProductsData);
      setLowStock(lowStockData);
      setDeadStock(deadStockData);
      setStaff(staffData);
    } catch (err) {
      console.error('Error loading dashboard analytics:', err);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    loadDashboardData(selectedDays);
  }, [selectedDays, useCustomRange, customFrom, customTo]);

  const handleRestockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restockProduct) return;
    const qty = parseInt(restockQty, 10);
    const cost = restockCost ? parseFloat(restockCost) : undefined;

    setIsSubmittingRestock(true);
    try {
      await api.adjustStock(restockProduct.id, {
        quantityDelta: qty,
        movementType: 'PURCHASE',
        unitCost: cost,
        notes: `Quick restock from low-stock alert dashboard`,
      });
      setRestockProduct(null);
      loadDashboardData(selectedDays);
    } catch (err: any) {
      alert(err.message || 'Restock failed');
    } finally {
      setIsSubmittingRestock(false);
    }
  };

  // Export Sales Summary as CSV
  const handleExportCSV = () => {
    if (!trends || trends.length === 0) return;
    const headers = ['Date', `Revenue (${currency})`, `COGS (${currency})`, `Net Profit (${currency})`, 'Orders'];
    const rows = trends.map((t) => [
      t.date,
      t.revenue.toFixed(2),
      t.cogs.toFixed(2),
      t.profit.toFixed(2),
      t.orders,
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `${store?.slug || 'store'}_sales_analytics_${selectedDays}d.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (isLoading || !kpis) {
    return (
      <div className="p-8 text-center text-slate-400 flex flex-col items-center justify-center min-h-[60vh] space-y-3">
        <Loader2 className="animate-spin w-9 h-9 text-emerald-500" />
        <span className="text-sm font-medium">Loading Real-Time Analytics Engine...</span>
      </div>
    );
  }

  const periodLabel = useCustomRange
    ? `${customFrom} → ${customTo}`
    : selectedDays === 1
    ? "Today's"
    : selectedDays === 7
    ? 'Last 7 Days'
    : 'Last 30 Days';

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 animate-in fade-in duration-200">
      {/* Top Header & Range Selectors */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-emerald-400">
            <TrendingUp className="w-6 h-6" />
            <h1 className="text-2xl font-black text-white tracking-tight">
              Store Intelligence & Profit Hub
            </h1>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Real-time True Net Profit, COGS breakdown, and inventory velocity for {store?.name}.
          </p>
        </div>

        <div className="flex items-center space-x-2.5 flex-wrap gap-y-2">
          {/* Date Range Tabs */}
          <div className="flex items-center bg-slate-900 border border-slate-800 rounded-xl p-1">
            {[
              { label: 'Today', days: 1 },
              { label: '7 Days', days: 7 },
              { label: '30 Days', days: 30 },
            ].map((tab) => (
              <button
                key={tab.days}
                onClick={() => {
                  setUseCustomRange(false);
                  setSelectedDays(tab.days);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  !useCustomRange && selectedDays === tab.days
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
            <button
              onClick={() => setUseCustomRange(true)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center space-x-1 ${
                useCustomRange
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Calendar className="w-3 h-3" />
              <span>Custom</span>
            </button>
          </div>

          {useCustomRange && (
            <div className="flex items-center space-x-1.5 bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1 text-xs font-mono">
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="bg-transparent text-white focus:outline-none text-[11px]"
              />
              <span className="text-slate-500">→</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="bg-transparent text-white focus:outline-none text-[11px]"
              />
            </div>
          )}

          {/* Export CSV Button */}
          <button
            onClick={handleExportCSV}
            title="Export Trends to CSV"
            className="flex items-center space-x-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-200 rounded-xl transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">Export CSV</span>
          </button>

          {/* Refresh Button */}
          <button
            onClick={() => loadDashboardData(selectedDays)}
            disabled={isRefreshing}
            className="p-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white rounded-xl transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-emerald-400' : ''}`} />
          </button>
        </div>
      </div>

      {/* KPI Cards (4 Metrics) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Gross Revenue */}
        <div className="p-5 bg-slate-900 border border-slate-800 rounded-2xl relative overflow-hidden shadow-sm">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              {periodLabel} Gross Sales
            </span>
            <div className="p-2 bg-emerald-500/10 text-emerald-400 rounded-xl">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black font-mono text-white">
            {kpis.todayGrossSales.toFixed(2)}{' '}
            <span className="text-xs font-sans font-bold text-slate-400">{currency}</span>
          </div>
          <div className="text-xs text-slate-400 mt-2 flex items-center justify-between">
            <span className="text-emerald-400 font-semibold">{kpis.todayOrdersCount} orders</span>
            <span>AOV: {kpis.averageOrderValue.toFixed(2)} {currency}</span>
          </div>
        </div>

        {/* Cost of Goods Sold (COGS) */}
        <div className="p-5 bg-slate-900 border border-slate-800 rounded-2xl relative overflow-hidden shadow-sm">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              {periodLabel} COGS
            </span>
            <div className="p-2 bg-blue-500/10 text-blue-400 rounded-xl">
              <Package className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black font-mono text-slate-200">
            {kpis.todayCOGS.toFixed(2)}{' '}
            <span className="text-xs font-sans font-bold text-slate-400">{currency}</span>
          </div>
          <div className="text-xs text-slate-400 mt-2">
            <span>Supplier product cost at time of sale</span>
          </div>
        </div>

        {/* True Net Profit */}
        <div className="p-5 bg-gradient-to-br from-emerald-950/50 to-slate-900 border border-emerald-500/30 rounded-2xl relative overflow-hidden shadow-sm">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
              True Net Profit
            </span>
            <div className="p-2 bg-emerald-500/20 text-emerald-300 rounded-xl">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black font-mono text-emerald-400">
            {kpis.todayNetProfit.toFixed(2)}{' '}
            <span className="text-xs font-sans font-bold text-emerald-300">{currency}</span>
          </div>
          <div className="text-xs text-emerald-300/80 mt-2 flex items-center justify-between">
            <span>Profit Margin:</span>
            <span className="font-bold text-emerald-300 font-mono text-sm">
              {kpis.profitMargin.toFixed(1)}%
            </span>
          </div>
        </div>

        {/* Inventory Velocity Alerts */}
        <div className="p-5 bg-slate-900 border border-slate-800 rounded-2xl relative overflow-hidden shadow-sm">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Stock Warnings
            </span>
            <div className="p-2 bg-amber-500/10 text-amber-400 rounded-xl">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline space-x-3">
            <div className="text-2xl font-black font-mono text-amber-400">
              {kpis.lowStockCount}{' '}
              <span className="text-xs font-sans font-normal text-slate-400">Low Stock</span>
            </div>
            <div className="text-lg font-bold font-mono text-slate-400">
              / {kpis.deadStockCount}{' '}
              <span className="text-xs font-sans font-normal text-slate-500">Dead</span>
            </div>
          </div>
          <div className="text-xs text-slate-400 mt-2 flex items-center space-x-1">
            <Clock className="w-3.5 h-3.5 text-slate-500" />
            <span>Dead stock: 0 sales in 30 days</span>
          </div>
        </div>
      </div>

      {/* Visual Charts Row: Trends & Top Products */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Area Chart: Revenue vs COGS vs Net Profit */}
        <div className="lg:col-span-2 p-5 bg-slate-900 border border-slate-800 rounded-3xl space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <BarChart3 className="w-5 h-5 text-emerald-400" />
              <h3 className="font-bold text-sm text-white">Revenue & Net Profit Velocity</h3>
            </div>
            <span className="text-[11px] font-mono text-slate-400">
              {trends.length} Days Timeline
            </span>
          </div>

          <div className="h-72 w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trends} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorRev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="colorProfit" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.4} />
                <XAxis
                  dataKey="date"
                  stroke="#64748b"
                  fontSize={11}
                  tickFormatter={(val) => val.slice(5)}
                />
                <YAxis stroke="#64748b" fontSize={11} tickFormatter={(val) => `${val}`} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '0.75rem',
                    fontSize: '12px',
                    fontFamily: 'monospace',
                  }}
                  formatter={(val: any) => [`${parseFloat(val).toFixed(2)} ${currency}`, '']}
                />
                <Legend
                  wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }}
                  iconType="circle"
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  name="Gross Sales"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#colorRev)"
                />
                <Area
                  type="monotone"
                  dataKey="profit"
                  name="True Net Profit"
                  stroke="#06b6d4"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#colorProfit)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Top Products Bar Chart */}
        <div className="p-5 bg-slate-900 border border-slate-800 rounded-3xl space-y-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-white">Top Products by Revenue</h3>
            <span className="text-[11px] font-mono text-slate-400">Top 8</span>
          </div>

          {topProducts.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-slate-500 text-xs">
              <Package className="w-8 h-8 mb-2 text-slate-700" />
              <span>No product sales recorded in this period</span>
            </div>
          ) : (
            <div className="h-72 w-full pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topProducts} layout="vertical" margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.3} horizontal={false} />
                  <XAxis type="number" stroke="#64748b" fontSize={10} />
                  <YAxis
                    dataKey="name"
                    type="category"
                    stroke="#94a3b8"
                    fontSize={10}
                    width={80}
                    tickFormatter={(val) => (val.length > 11 ? `${val.slice(0, 10)}…` : val)}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      borderRadius: '0.75rem',
                      fontSize: '11px',
                      fontFamily: 'monospace',
                    }}
                    formatter={(val: any) => [`${parseFloat(val).toFixed(2)} ${currency}`, 'Revenue']}
                  />
                  <Bar dataKey="totalRevenue" name="Revenue" fill="#10b981" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Two Column Section: Low Stock Restock & Dead Stock Clearance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Low Stock Alerts */}
        <div className="p-5 bg-slate-900 border border-slate-800 rounded-3xl space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <AlertTriangle className="w-5 h-5 text-amber-400" />
              <h3 className="font-bold text-sm text-white">Low Stock Restock Alerts</h3>
            </div>
            <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-amber-500/20 text-amber-300">
              {lowStock.length} items
            </span>
          </div>

          <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
            {lowStock.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-8">
                All inventory levels are currently above reorder thresholds.
              </p>
            ) : (
              lowStock.map((prod) => (
                <div
                  key={prod.id}
                  className="p-3 bg-slate-950 rounded-xl border border-slate-800/80 flex items-center justify-between space-x-3"
                >
                  <div>
                    <h5 className="font-semibold text-xs text-white line-clamp-1">{prod.name}</h5>
                    <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                      SKU: {prod.sku} • Threshold: {prod.lowStockThreshold}
                    </p>
                  </div>

                  <div className="flex items-center space-x-3 shrink-0">
                    <span className="font-mono text-xs font-bold px-2 py-1 rounded bg-amber-500/20 text-amber-300">
                      {prod.currentStock} left
                    </span>
                    <button
                      onClick={() => {
                        setRestockProduct(prod);
                        setRestockCost(prod.currentCostPrice ? prod.currentCostPrice.toString() : '');
                        setRestockQty('20');
                      }}
                      className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold transition-colors flex items-center space-x-1"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Restock</span>
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Dead Stock Clearance */}
        <div className="p-5 bg-slate-900 border border-slate-800 rounded-3xl space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Clock className="w-5 h-5 text-slate-400" />
              <h3 className="font-bold text-sm text-white">Dead-Stock Clearance Planner</h3>
            </div>
            <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-slate-800 text-slate-400">
              {deadStock.length} stagnant
            </span>
          </div>

          <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
            {deadStock.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-8">
                Zero dead stock detected! All active products had sales in the last 30 days.
              </p>
            ) : (
              deadStock.map((prod) => (
                <div
                  key={prod.id}
                  className="p-3 bg-slate-950 rounded-xl border border-slate-800/80 flex items-center justify-between space-x-3"
                >
                  <div>
                    <h5 className="font-semibold text-xs text-white line-clamp-1">{prod.name}</h5>
                    <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                      Tied capital: {(prod.currentStock * (prod.currentCostPrice || 0)).toFixed(2)}{' '}
                      {currency}
                    </p>
                  </div>

                  <span className="font-mono text-xs text-slate-400 bg-slate-800 px-2 py-1 rounded">
                    {prod.currentStock} units idle
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Cashier / Staff Performance Table */}
      <div className="p-5 bg-slate-900 border border-slate-800 rounded-3xl space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Users className="w-5 h-5 text-emerald-400" />
            <h3 className="font-bold text-sm text-white">Cashier & Staff Sales Velocity</h3>
          </div>
          <span className="text-xs text-slate-400">{staff.length} Active Staff</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-800/60 text-slate-400 font-semibold border-b border-slate-700">
              <tr>
                <th className="py-2.5 px-4">STAFF MEMBER</th>
                <th className="py-2.5 px-4">ROLE</th>
                <th className="py-2.5 px-4 text-center">TICKETS PROCESSED</th>
                <th className="py-2.5 px-4 text-right">TOTAL SALES</th>
                <th className="py-2.5 px-4 text-right">AVG TICKET</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 font-mono">
              {staff.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500 font-sans">
                    No sales assigned to cashiers yet.
                  </td>
                </tr>
              ) : (
                staff.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-800/40 transition-colors">
                    <td className="py-3 px-4 font-sans font-semibold text-white">
                      {m.name}
                      <span className="block text-[11px] font-normal text-slate-400">{m.email}</span>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-800 text-slate-300">
                        {m.role}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center text-slate-300">{m.ordersCount}</td>
                    <td className="py-3 px-4 text-right font-bold text-emerald-400">
                      {m.totalRevenue.toFixed(2)} {currency}
                    </td>
                    <td className="py-3 px-4 text-right text-slate-300">
                      {m.averageTicket.toFixed(2)} {currency}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Quick Restock Modal */}
      {restockProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-sm p-6 space-y-4 shadow-2xl">
            <h3 className="font-bold text-base text-white">
              Restock: {restockProduct.name}
            </h3>
            <p className="text-xs text-slate-400">
              Current stock: <span className="font-bold text-amber-400">{restockProduct.currentStock} units</span>
            </p>

            <form onSubmit={handleRestockSubmit} className="space-y-3 pt-2">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Intake Quantity *
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  autoFocus
                  value={restockQty}
                  onChange={(e) => setRestockQty(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Supplier Unit Cost ({currency})
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={restockCost}
                  onChange={(e) => setRestockCost(e.target.value)}
                  placeholder={`e.g. ${restockProduct.currentCostPrice || 50}`}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-3">
                <button
                  type="button"
                  disabled={isSubmittingRestock}
                  onClick={() => setRestockProduct(null)}
                  className="py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingRestock}
                  className="py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow-md transition-colors flex items-center justify-center space-x-1"
                >
                  {isSubmittingRestock ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <span>Add to Stock</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
