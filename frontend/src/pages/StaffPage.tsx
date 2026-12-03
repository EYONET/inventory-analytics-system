import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import {
  Users,
  Plus,
  Shield,
  UserCheck,
  UserX,
  AlertCircle,
  Edit2,
  KeyRound,
  Search,
  Copy,
  Check,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  X,
  Loader2,
  Receipt,
  TrendingUp,
} from 'lucide-react';

interface StaffMember {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: 'STORE_ADMIN' | 'CASHIER';
  isActive: boolean;
  createdAt: string;
  ordersCount?: number;
  totalRevenue?: number;
  averageTicket?: number;
}

const generateTempPassword = (): string => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let result = '';
  for (let i = 0; i < 10; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
};

export const StaffPage: React.FC = () => {
  const { user: currentUser, store } = useAuth();
  const currency = store?.currency || 'ETB';

  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'STORE_ADMIN' | 'CASHIER'>('ALL');
  const [isLoading, setIsLoading] = useState(true);

  // Add Staff Modal State
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'CASHIER' | 'STORE_ADMIN'>('CASHIER');
  const [addError, setAddError] = useState<string | null>(null);
  const [isSubmittingAdd, setIsSubmittingAdd] = useState(false);
  const [copiedPassword, setCopiedPassword] = useState(false);

  // Edit / Password Reset Modal State
  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editRole, setEditRole] = useState<'CASHIER' | 'STORE_ADMIN'>('CASHIER');
  const [resetPassword, setResetPassword] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);

  // Toast notifications
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 3500);
  }, []);

  const loadStaff = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await api.getStaff();
      setStaff(data);
    } catch (err: any) {
      showToast('error', err.message || 'Failed to load staff roster');
    } finally {
      setIsLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadStaff();
  }, [loadStaff]);

  const handleOpenAdd = () => {
    setName('');
    setEmail('');
    setPhone('');
    setPassword(generateTempPassword());
    setRole('CASHIER');
    setAddError(null);
    setCopiedPassword(false);
    setIsAddOpen(true);
  };

  const handleCopyPassword = async (value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedPassword(true);
      setTimeout(() => setCopiedPassword(false), 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError(null);
    setIsSubmittingAdd(true);
    try {
      await api.createStaff({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
        password,
        role,
      });
      setIsAddOpen(false);
      showToast('success', `Staff account created for ${name.trim()}`);
      loadStaff();
    } catch (err: any) {
      setAddError(err.message || 'Failed to create staff member');
    } finally {
      setIsSubmittingAdd(false);
    }
  };

  const handleOpenEdit = (member: StaffMember) => {
    setEditingStaff(member);
    setEditName(member.name);
    setEditPhone(member.phone || '');
    setEditRole(member.role);
    setResetPassword('');
    setEditError(null);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaff) return;
    setEditError(null);
    setIsSubmittingEdit(true);

    try {
      const payload: Record<string, any> = {
        name: editName.trim(),
        phone: editPhone.trim() || undefined,
      };
      if (editingStaff.id !== currentUser?.id) {
        payload.role = editRole;
      }
      if (resetPassword.trim()) {
        payload.password = resetPassword.trim();
      }

      await api.updateStaff(editingStaff.id, payload);
      setEditingStaff(null);
      showToast('success', `Updated profile for ${editName.trim()}`);
      loadStaff();
    } catch (err: any) {
      setEditError(err.message || 'Failed to update staff member');
    } finally {
      setIsSubmittingEdit(false);
    }
  };

  const handleToggleActive = async (member: StaffMember) => {
    try {
      const updated = await api.toggleStaffActive(member.id);
      showToast(
        'success',
        `${member.name} has been ${updated.isActive ? 'activated' : 'deactivated'}.`,
      );
      loadStaff();
    } catch (err: any) {
      showToast('error', err.message || 'Failed to update account status');
    }
  };

  const filteredStaff = staff.filter((member) => {
    const matchesRole = roleFilter === 'ALL' || member.role === roleFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      member.name.toLowerCase().includes(q) ||
      member.email.toLowerCase().includes(q) ||
      (member.phone && member.phone.toLowerCase().includes(q));
    return matchesRole && matchesQuery;
  });

  const activeCount = staff.filter((m) => m.isActive).length;
  const managerCount = staff.filter((m) => m.role === 'STORE_ADMIN').length;
  const cashierCount = staff.filter((m) => m.role === 'CASHIER').length;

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
          <div className="flex items-center space-x-2 text-emerald-400">
            <Users className="w-6 h-6" />
            <h1 className="text-2xl font-black text-white tracking-tight">
              Staff & Role Permissions
            </h1>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Manage cashiers, store managers, temporary credentials, and individual counter velocity for{' '}
            {store?.name}.
          </p>
        </div>

        <button
          onClick={handleOpenAdd}
          className="flex items-center space-x-1.5 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white rounded-xl shadow-md transition-colors self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add Cashier / Staff</span>
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 bg-slate-900 border border-slate-800 rounded-2xl">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Total Team
          </span>
          <div className="text-2xl font-black font-mono text-white mt-1">{staff.length}</div>
        </div>
        <div className="p-4 bg-slate-900 border border-slate-800 rounded-2xl">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Active Logins
          </span>
          <div className="text-2xl font-black font-mono text-emerald-400 mt-1">{activeCount}</div>
        </div>
        <div className="p-4 bg-slate-900 border border-slate-800 rounded-2xl">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Store Managers
          </span>
          <div className="text-2xl font-black font-mono text-purple-400 mt-1">{managerCount}</div>
        </div>
        <div className="p-4 bg-slate-900 border border-slate-800 rounded-2xl">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            POS Cashiers
          </span>
          <div className="text-2xl font-black font-mono text-cyan-400 mt-1">{cashierCount}</div>
        </div>
      </div>

      {/* Search & Role Filters */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-900 p-3.5 rounded-2xl border border-slate-800">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search staff by name, email, or phone..."
            className="w-full bg-slate-800 border border-slate-700 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500 placeholder-slate-500"
          />
        </div>

        <div className="flex items-center space-x-2 w-full sm:w-auto">
          {[
            { id: 'ALL', label: 'All Roles' },
            { id: 'STORE_ADMIN', label: 'Store Managers' },
            { id: 'CASHIER', label: 'Cashiers' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setRoleFilter(tab.id as any)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                roleFilter === tab.id
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Staff Grid */}
      {isLoading ? (
        <div className="p-12 text-center text-slate-400 flex flex-col items-center justify-center space-y-2">
          <Loader2 className="w-7 h-7 animate-spin text-emerald-400" />
          <span className="text-xs font-medium">Loading staff directory...</span>
        </div>
      ) : filteredStaff.length === 0 ? (
        <div className="p-12 text-center bg-slate-900 border border-slate-800 rounded-3xl text-slate-500 text-xs">
          No staff accounts found matching your filter criteria.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredStaff.map((member) => {
            const isSelf = member.id === currentUser?.id;

            return (
              <div
                key={member.id}
                className={`p-5 bg-slate-900 border rounded-3xl space-y-4 shadow-sm flex flex-col justify-between transition-colors ${
                  member.isActive
                    ? 'border-slate-800 hover:border-slate-700'
                    : 'border-slate-800/60 opacity-65'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center space-x-1.5">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider flex items-center space-x-1 ${
                          member.role === 'STORE_ADMIN'
                            ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                            : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        }`}
                      >
                        {member.role === 'STORE_ADMIN' && <Shield className="w-3 h-3 mr-1" />}
                        <span>{member.role === 'STORE_ADMIN' ? 'Store Manager' : 'Cashier'}</span>
                      </span>
                      {isSelf && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 text-slate-300 border border-slate-700">
                          You
                        </span>
                      )}
                    </div>

                    <span
                      className={`text-[11px] font-semibold ${
                        member.isActive ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {member.isActive ? 'Active' : 'Deactivated'}
                    </span>
                  </div>

                  <h4 className="font-bold text-base text-white mt-3">{member.name}</h4>
                  <p className="text-xs text-slate-400 font-mono mt-0.5">{member.email}</p>
                  {member.phone && (
                    <p className="text-xs text-slate-400 font-mono mt-0.5">{member.phone}</p>
                  )}

                  {/* Per-Cashier Telemetry */}
                  <div className="mt-4 p-3 bg-slate-950 rounded-2xl border border-slate-800/80 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-[10px] text-slate-500 uppercase font-semibold flex items-center space-x-1">
                        <Receipt className="w-3 h-3" />
                        <span>Sales</span>
                      </span>
                      <span className="font-mono font-bold text-slate-200 mt-0.5 block">
                        {member.ordersCount || 0} tickets
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-slate-500 uppercase font-semibold flex items-center justify-end space-x-1">
                        <TrendingUp className="w-3 h-3 text-emerald-400" />
                        <span>Revenue</span>
                      </span>
                      <span className="font-mono font-bold text-emerald-400 mt-0.5 block">
                        {(member.totalRevenue || 0).toFixed(2)} {currency}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-800 flex items-center justify-between">
                  <button
                    onClick={() => handleOpenEdit(member)}
                    className="flex items-center space-x-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold transition-colors"
                  >
                    <Edit2 className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Edit / Reset PW</span>
                  </button>

                  {!isSelf && (
                    <button
                      onClick={() => handleToggleActive(member)}
                      className={`flex items-center space-x-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        member.isActive
                          ? 'bg-slate-800 hover:bg-rose-500/20 text-slate-300 hover:text-rose-400'
                          : 'bg-emerald-600/20 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-600/30'
                      }`}
                    >
                      {member.isActive ? (
                        <>
                          <UserX className="w-3.5 h-3.5" />
                          <span>Deactivate</span>
                        </>
                      ) : (
                        <>
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Activate</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Staff Modal */}
      {isAddOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl w-full max-w-md overflow-hidden shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-white">Create Staff Account</h3>
              <button
                onClick={() => setIsAddOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {addError && (
              <div className="p-3 bg-rose-500/20 border border-rose-500/30 rounded-xl text-rose-300 text-xs flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{addError}</span>
              </div>
            )}

            <form onSubmit={handleAddSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Selamawit Bekele"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Login Email *</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="selam@bole.com"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Role</label>
                  <select
                    value={role}
                    onChange={(e: any) => setRole(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="CASHIER">Cashier (POS Only)</option>
                    <option value="STORE_ADMIN">Store Manager</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Phone (Optional)</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+2519..."
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-300">
                    Temporary Login Password *
                  </label>
                  <button
                    type="button"
                    onClick={() => setPassword(generateTempPassword())}
                    className="text-[11px] text-emerald-400 hover:text-emerald-300 flex items-center space-x-1 font-semibold"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Regenerate</span>
                  </button>
                </div>
                <div className="relative flex items-center">
                  <input
                    type="text"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 6 characters"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl pl-3.5 pr-10 py-2 text-sm font-mono text-white focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => handleCopyPassword(password)}
                    title="Copy temporary password"
                    className="absolute right-2.5 text-slate-400 hover:text-emerald-400 p-1"
                  >
                    {copiedPassword ? (
                      <Check className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  Share this temporary password with the employee so they can sign in.
                </p>
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  disabled={isSubmittingAdd}
                  onClick={() => setIsAddOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingAdd}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl shadow-md flex items-center space-x-1.5"
                >
                  {isSubmittingAdd && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Create Account</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Staff & Password Reset Modal */}
      {editingStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl w-full max-w-md overflow-hidden shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-white">Edit Staff Profile</h3>
                <p className="text-xs text-slate-400 font-mono">{editingStaff.email}</p>
              </div>
              <button
                onClick={() => setEditingStaff(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {editError && (
              <div className="p-3 bg-rose-500/20 border border-rose-500/30 rounded-xl text-rose-300 text-xs flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{editError}</span>
              </div>
            )}

            <form onSubmit={handleEditSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Role</label>
                  <select
                    value={editRole}
                    disabled={editingStaff.id === currentUser?.id}
                    onChange={(e: any) => setEditRole(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500 disabled:opacity-50"
                  >
                    <option value="CASHIER">Cashier (POS Only)</option>
                    <option value="STORE_ADMIN">Store Manager</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Phone</label>
                  <input
                    type="tel"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    placeholder="+2519..."
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-800">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-amber-400 flex items-center space-x-1">
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Reset Password (Optional)</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setResetPassword(generateTempPassword())}
                    className="text-[11px] text-emerald-400 hover:text-emerald-300 font-semibold"
                  >
                    Generate New
                  </button>
                </div>
                <input
                  type="text"
                  minLength={6}
                  value={resetPassword}
                  onChange={(e) => setResetPassword(e.target.value)}
                  placeholder="Leave blank to keep existing password"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-xs font-mono text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  disabled={isSubmittingEdit}
                  onClick={() => setEditingStaff(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingEdit}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl shadow-md flex items-center space-x-1.5"
                >
                  {isSubmittingEdit && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Changes</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
