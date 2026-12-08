const BASE_URL = '/api';

export const getAuthToken = (): string | null => {
  return localStorage.getItem('token');
};

export const setAuthToken = (token: string): void => {
  localStorage.setItem('token', token);
};

export const removeAuthToken = (): void => {
  localStorage.removeItem('token');
};

export const getRefreshToken = (): string | null => {
  return localStorage.getItem('refreshToken');
};

export const setRefreshToken = (token: string): void => {
  localStorage.setItem('refreshToken', token);
};

export const removeRefreshToken = (): void => {
  localStorage.removeItem('refreshToken');
};

let inflightRefresh: Promise<string | null> | null = null;

async function attemptTokenRefresh(): Promise<string | null> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return null;

  if (!inflightRefresh) {
    inflightRefresh = (async () => {
      try {
        const res = await fetch(`${BASE_URL}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
        });

        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.success || !json?.data?.token) {
          removeAuthToken();
          removeRefreshToken();
          window.dispatchEvent(new Event('auth:expired'));
          return null;
        }

        setAuthToken(json.data.token);
        if (json.data.refreshToken) {
          setRefreshToken(json.data.refreshToken);
        }
        return json.data.token as string;
      } catch {
        return null;
      } finally {
        inflightRefresh = null;
      }
    })();
  }

  return inflightRefresh;
}

async function requestRaw<T>(endpoint: string, options: RequestInit = {}, isRetry = false): Promise<{ data: T; meta?: any }> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  // Attempt transparent access token refresh once on 401 for non-auth endpoints
  const isAuthEndpoint =
    endpoint.startsWith('/auth/login') ||
    endpoint.startsWith('/auth/register-store') ||
    endpoint.startsWith('/auth/refresh');

  if (response.status === 401 && !isRetry && !isAuthEndpoint && getRefreshToken()) {
    const newToken = await attemptTokenRefresh();
    if (newToken) {
      return requestRaw<T>(endpoint, options, true);
    }
  }

  const json = await response.json().catch(() => ({ success: false, error: 'Network response was not JSON' }));

  if (!response.ok || !json.success) {
    const errorMsg =
      typeof json.error === 'string'
        ? json.error
        : (json.error?.message || json.message || `Request failed with status ${response.status}`);
    throw new Error(errorMsg);
  }

  return { data: json.data as T, meta: json.meta };
}

async function request<T>(endpoint: string, options: RequestInit = {}, isRetry = false): Promise<T> {
  const res = await requestRaw<T>(endpoint, options, isRetry);
  return res.data;
}

export const api = {
  // Auth
  login: (credentials: { email: string; password: string }) =>
    request<{ token: string; refreshToken?: string; user: any }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    }),

  registerStore: (data: any) =>
    request<{ token: string; refreshToken?: string; store: any; user: any }>('/auth/register-store', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  logout: (refreshToken?: string | null) =>
    request<any>('/auth/logout', {
      method: 'POST',
      body: JSON.stringify(refreshToken ? { refreshToken } : {}),
    }),

  changePassword: (data: { currentPassword: string; newPassword: string; confirmPassword: string }) =>
    request<any>('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getMe: () => request<any>('/auth/me'),

  // Products
  getProducts: (params?: {
    category?: string;
    search?: string;
    activeOnly?: boolean;
    stockStatus?: 'LOW' | 'OUT';
    cursor?: string;
    limit?: number;
  }) => {
    const query = new URLSearchParams();
    if (params?.category) query.append('category', params.category);
    if (params?.search) query.append('search', params.search);
    if (params?.activeOnly !== undefined) query.append('activeOnly', String(params.activeOnly));
    if (params?.stockStatus) query.append('stockStatus', params.stockStatus);
    if (params?.cursor) query.append('cursor', params.cursor);
    if (params?.limit) query.append('limit', String(params.limit));
    return request<any[]>(`/products?${query.toString()}`);
  },

  renameCategory: (fromCategory: string, toCategory: string) =>
    request<{ updatedCount: number }>('/products/categories/rename', {
      method: 'POST',
      body: JSON.stringify({ fromCategory, toCategory }),
    }),

  getProductByBarcode: (barcode: string) =>
    request<any>(`/products/barcode/${encodeURIComponent(barcode)}`),

  createProduct: (data: any) =>
    request<any>('/products', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateProduct: (id: string, data: any) =>
    request<any>(`/products/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  adjustStock: (id: string, data: any) =>
    request<any>(`/products/${id}/adjust-stock`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  bulkImportProducts: (products: any[]) =>
    request<any>('/products/bulk-import', {
      method: 'POST',
      body: JSON.stringify({ products }),
    }),

  deleteProduct: (id: string) =>
    request<any>(`/products/${id}`, {
      method: 'DELETE',
    }),

  // Orders & POS Checkout
  checkout: (data: any) =>
    request<any>('/orders/checkout', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getOrders: (params?: {
    receipt?: string;
    search?: string;
    status?: string;
    cashierId?: string;
    paymentMethod?: string;
    from?: string;
    to?: string;
    limit?: number;
    page?: number;
  }) => {
    const query = new URLSearchParams();
    if (params?.receipt) query.append('receipt', params.receipt);
    if (params?.search) query.append('search', params.search);
    if (params?.status) query.append('status', params.status);
    if (params?.cashierId) query.append('cashierId', params.cashierId);
    if (params?.paymentMethod) query.append('paymentMethod', params.paymentMethod);
    if (params?.from) query.append('from', params.from);
    if (params?.to) query.append('to', params.to);
    if (params?.limit) query.append('limit', String(params.limit));
    if (params?.page) query.append('page', String(params.page));
    return request<any[]>(`/orders?${query.toString()}`);
  },

  getOrdersPaginated: (params?: {
    receipt?: string;
    search?: string;
    status?: string;
    cashierId?: string;
    paymentMethod?: string;
    from?: string;
    to?: string;
    limit?: number;
    page?: number;
  }) => {
    const query = new URLSearchParams();
    if (params?.receipt) query.append('receipt', params.receipt);
    if (params?.search) query.append('search', params.search);
    if (params?.status) query.append('status', params.status);
    if (params?.cashierId) query.append('cashierId', params.cashierId);
    if (params?.paymentMethod) query.append('paymentMethod', params.paymentMethod);
    if (params?.from) query.append('from', params.from);
    if (params?.to) query.append('to', params.to);
    if (params?.limit) query.append('limit', String(params.limit));
    if (params?.page) query.append('page', String(params.page));
    return requestRaw<any[]>(`/orders?${query.toString()}`);
  },

  getOrderReceipt: (id: string) =>
    request<any>(`/orders/${id}/receipt`),

  voidOrder: (id: string, reason: string, managerPin?: string) =>
    request<any>(`/orders/${id}/void`, {
      method: 'POST',
      body: JSON.stringify({ reason, managerPin }),
    }),

  // Analytics (Store Admin)
  getDashboardKPIs: (days = 1, range?: { from?: string; to?: string }) => {
    const query = new URLSearchParams({ days: String(days) });
    if (range?.from) query.append('from', range.from);
    if (range?.to) query.append('to', range.to);
    return request<any>(`/analytics/dashboard?${query.toString()}`);
  },
  getSalesTrends: (days = 7, range?: { from?: string; to?: string }) => {
    const query = new URLSearchParams({ days: String(days) });
    if (range?.from) query.append('from', range.from);
    if (range?.to) query.append('to', range.to);
    return request<any[]>(`/analytics/trends?${query.toString()}`);
  },
  getTopProducts: (days = 30, limit = 10, range?: { from?: string; to?: string }) => {
    const query = new URLSearchParams({ days: String(days), limit: String(limit) });
    if (range?.from) query.append('from', range.from);
    if (range?.to) query.append('to', range.to);
    return request<any[]>(`/analytics/top-products?${query.toString()}`);
  },
  getLowStockItems: () => request<any[]>('/analytics/low-stock'),
  getDeadStockItems: (days = 30) => request<any[]>(`/analytics/dead-stock?days=${days}`),
  getStaffPerformance: (range?: { from?: string; to?: string; days?: number }) => {
    const query = new URLSearchParams();
    if (range?.from) query.append('from', range.from);
    if (range?.to) query.append('to', range.to);
    if (range?.days) query.append('days', String(range.days));
    const qs = query.toString();
    return request<any[]>(`/analytics/staff${qs ? `?${qs}` : ''}`);
  },

  // Staff Management (Store Admin)
  getStaff: () => request<any[]>('/staff'),
  createStaff: (data: any) =>
    request<any>('/staff', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateStaff: (id: string, data: any) =>
    request<any>(`/staff/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  toggleStaffActive: (id: string) =>
    request<any>(`/staff/${id}/toggle`, {
      method: 'PATCH',
    }),

  // Super Admin
  getPlatformStats: () => request<any>('/super-admin/stats'),
  getPlatformRevenueTrends: (months = 6) =>
    request<any[]>(`/super-admin/revenue-trends?months=${months}`),
  getAllTenants: (params?: { search?: string; status?: string }) => {
    const query = new URLSearchParams();
    if (params?.search) query.append('search', params.search);
    if (params?.status) query.append('status', params.status);
    return request<any[]>(`/super-admin/tenants?${query.toString()}`);
  },
  getTenantDetails: (id: string) => request<any>(`/super-admin/tenants/${id}`),
  activateTenant: (
    id: string,
    data?: {
      days?: number;
      subscriptionMonths?: number;
      paymentMethod?: 'CASH' | 'TELEBIRR' | 'CBE_BIRR' | 'MPESA' | 'CARD' | 'STORE_CREDIT';
      paymentReference?: string;
      amountPaid?: number;
      notes?: string;
    },
  ) =>
    request<any>(`/super-admin/tenants/${id}/activate`, {
      method: 'POST',
      body: JSON.stringify(data || {}),
    }),
  toggleTenantStatus: (id: string, reason?: string) =>
    request<any>(`/super-admin/tenants/${id}/toggle-status`, {
      method: 'POST',
      body: JSON.stringify(reason ? { reason } : {}),
    }),
};

