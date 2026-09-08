/**
 * Central API Client for Restaurant AI FastAPI Backend.
 * Base URL: http://localhost:8000/api/v1
 */

export const getApiHost = () => {
  if (typeof window !== "undefined" && window.location && window.location.hostname) {
    return `http://${window.location.hostname}:8000`;
  }
  return "http://localhost:8000";
};

export const getApiBase = () => `${getApiHost()}/api/v1`;

class ApiClient {
  private async request<T>(
    endpoint: string,
    options: RequestInit = {},
    jwtToken?: string,
    retries = 2
  ): Promise<T> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...(options.headers as Record<string, string>),
    };

    if (jwtToken) {
      headers["Authorization"] = `Bearer ${jwtToken}`;
    }

    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const response = await fetch(`${getApiBase()}${endpoint}`, {
          ...options,
          headers,
        });

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          const message =
            errorData.detail || `API error (${response.status}): ${response.statusText}`;
          throw new Error(message);
        }

        return await response.json();
      } catch (err: unknown) {
        const isNetworkError = err instanceof TypeError || (err instanceof Error && err.message.includes("Failed to fetch"));
        if (isNetworkError && attempt < retries) {
          // Wait 500ms before retrying
          await new Promise((resolve) => setTimeout(resolve, 500));
          continue;
        }
        throw err;
      }
    }

    throw new Error("Unable to connect to server. Please check your connection.");
  }

  // --- Public / Customer Endpoints ---
  async getMenu() {
    return this.request("/menu");
  }

  async onboardCustomer(data: { name: string; phone_number?: string; table_id?: number; order_mode?: string; device_token?: string }) {
    return this.request("/customers/register", {
      method: "POST",
      body: JSON.stringify({
        name: data.name,
        phone: data.phone_number,
        table_id: data.table_id,
        order_mode: data.order_mode || "DINE_IN",
        device_token: data.device_token,
      }),
    });
  }

  async checkoutOrder(data: { customer_id: string; table_id: number; items: unknown[] }) {
    return this.request("/orders/checkout", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async appendOrder(orderId: string, data: { customer_id: string; items: unknown[] }) {
    return this.request(`/orders/${orderId}/add-items`, {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async trackOrder(orderId: string) {
    return this.request(`/orders/${orderId}/track`);
  }

  async getActiveTableOrder(tableId: number) {
    return this.request(`/orders/table/${tableId}/active`);
  }

  async getRecommendations(dishId: string) {
    return this.request(`/recommendations/${dishId}`);
  }

  async createPaymentIntent(data: { order_id: string; customer_id?: string; payment_method?: string }) {
    return this.request<{
      payment_id: string;
      order_id: string;
      amount: number;
      currency: string;
      gateway_provider: string;
      gateway_order_id: string;
      key_id: string;
      status: string;
    }>("/payments/create-intent", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async requestCashPayment(data: { order_id: string; customer_id?: string }) {
    return this.request<{
      status: string;
      payment_id: string;
      order_id: string;
      amount: number;
    }>("/payments/request-cash", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async verifyOnlinePayment(data: {
    payment_id: string;
    gateway_payment_id?: string;
    gateway_signature?: string;
    gateway_order_id?: string;
  }) {
    return this.request<{
      status: string;
      payment_id: string;
      order_id: string;
      amount: number;
      message: string;
    }>("/payments/verify-online", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async getPaymentTransactions() {
    return this.request<{
      transactions: Array<{
        id: string;
        payment_id: string;
        order_id: string;
        table: string;
        amount: number;
        currency: string;
        method: string;
        status: string;
        gateway: string;
        created_at: string;
      }>;
      total_count: number;
    }>("/payments/transactions", {
      method: "GET",
    });
  }

  async submitReview(data: {
    order_id: string;
    customer_id: string;
    table_id: number;
    rating: number;
    comment?: string;
  }) {
    return this.request("/reviews", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  // --- Admin Endpoints (Require JWT) ---
  async adminLogin(data: { username: string; password: string }) {
    return this.request("/admin/login", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async getFloorPlan(jwt: string) {
    return this.request("/admin/floor-plan", {}, jwt);
  }

  async getCrowdStatus(jwt: string) {
    return this.request("/crowd-control/status", {}, jwt);
  }

  async toggleRushMode(data: { enabled: boolean; buffer_min?: number }, jwt: string) {
    return this.request("/crowd-control/rush-mode", {
      method: "POST",
      body: JSON.stringify(data),
    }, jwt);
  }

  async pauseOrders(data: { duration_min: number }, jwt: string) {
    return this.request("/crowd-control/pause-orders", {
      method: "POST",
      body: JSON.stringify(data),
    }, jwt);
  }

  async getStationLoads(jwt: string) {
    return this.request("/crowd-control/station-loads", {}, jwt);
  }

  async verifyCashPayment(data: { order_id: string }, jwt: string) {
    return this.request("/payments/verify-cash", {
      method: "POST",
      body: JSON.stringify(data),
    }, jwt);
  }

  async updateOrderStatus(orderId: string, data: { new_status: string }, jwt: string) {
    return this.request(`/admin/orders/${orderId}/status`, {
      method: "PUT",
      body: JSON.stringify(data),
    }, jwt);
  }

  async clearTable(tableId: number, jwt: string) {
    return this.request(`/admin/tables/${tableId}/clear`, {
      method: "POST",
    }, jwt);
  }

  async createDish(data: unknown, jwt: string) {
    return this.request("/admin/menu", {
      method: "POST",
      body: JSON.stringify(data),
    }, jwt);
  }

  async updateDish(dishId: string, data: unknown, jwt: string) {
    return this.request(`/admin/menu/${dishId}`, {
      method: "PUT",
      body: JSON.stringify(data),
    }, jwt);
  }

  async deleteDish(dishId: string, jwt: string) {
    return this.request(`/admin/menu/${dishId}`, {
      method: "DELETE",
    }, jwt);
  }

  // --- 3D Model Generation ---
  async uploadDishPhoto(dishId: string, file: File, jwt: string) {
    const formData = new FormData();
    formData.append("file", file);

    const response = await fetch(`${getApiBase()}/admin/menu/${dishId}/upload`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${jwt}`,
      },
      body: formData,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.detail || `Upload failed (${response.status})`);
    }
    return response.json();
  }

  async generate3DModel(dishId: string, jwt: string) {
    return this.request(`/model3d/generate/${dishId}`, {
      method: "POST",
    }, jwt);
  }

  async get3DModelStatus(taskId: string) {
    return this.request(`/model3d/status/${taskId}`);
  }

  async getDish3DModel(dishId: string) {
    return this.request(`/model3d/dish/${dishId}`);
  }
}

export const api = new ApiClient();

// Convenience shortcuts
export const menuApi = {
  getMenu: () => api.getMenu(),
};

export const customerApi = {
  onboard: (data: { name: string; phone_number?: string; table_id?: number; order_mode?: string; device_token?: string }) =>
    api.onboardCustomer(data),
  getMe: (sessionToken: string) =>
    fetch(`${BILLING_BASE}/api/v1/customers/me`, {
      headers: { "X-Session-Token": sessionToken },
    }).then((r) => r.json()),
  getBill: (sessionToken: string) =>
    fetch(`${BILLING_BASE}/api/v1/customers/me/bill`, {
      headers: { "X-Session-Token": sessionToken },
    }).then((r) => r.json()),
};

export const orderApi = {
  checkout: (data: { customer_id: string; table_id: number; items: unknown[] }) =>
    api.checkoutOrder(data),
  addItems: (orderId: string, data: { customer_id: string; items: unknown[] }) =>
    api.appendOrder(orderId, data),
  track: (orderId: string) => api.trackOrder(orderId),
  getMyActive: (sessionToken?: string, customerId?: string) => {
    const params = new URLSearchParams();
    if (sessionToken) params.set("session_token", sessionToken);
    if (customerId) params.set("customer_id", customerId);
    return fetch(`${BILLING_BASE}/api/v1/orders/my-active?${params}`, {
      headers: sessionToken ? { "X-Session-Token": sessionToken } : {},
    }).then((r) => {
      if (!r.ok) throw new Error("No active order");
      return r.json();
    });
  },
  getActiveTableOrder: (tableId: number) => api.getActiveTableOrder(tableId),
};

export const tableApi = {
  resolveQr: (qrToken: string, sig?: string) => {
    const query = sig ? `?sig=${encodeURIComponent(sig)}` : "";
    return fetch(`${BILLING_BASE}/api/v1/admin/tables/public/qr/resolve/${qrToken}${query}`).then((r) => {
      if (!r.ok) throw new Error("Invalid or expired QR code");
      return r.json();
    });
  },
};

export const recommendationApi = {
  get: (dishId: string) => api.getRecommendations(dishId),
};

export const paymentApi = {
  createIntent: (data: { order_id: string; customer_id?: string; payment_method?: string }) => api.createPaymentIntent(data),
  requestCash: (data: { order_id: string; customer_id?: string }) =>
    api.requestCashPayment(data),
  verifyOnline: (data: {
    payment_id: string;
    gateway_payment_id?: string;
    gateway_signature?: string;
    gateway_order_id?: string;
  }) => api.verifyOnlinePayment(data),
  getTransactions: () => api.getPaymentTransactions(),
};

export const reviewApi = {
  submit: (data: {
    order_id: string;
    customer_id: string;
    table_id: number;
    rating: number;
    comment?: string;
  }) => api.submitReview(data),
};

export const adminApi = {
  login: (data: { username: string; password: string }) => api.adminLogin(data),
  getFloorPlan: (jwt: string) => api.getFloorPlan(jwt),
  getCrowdStatus: (jwt: string) => api.getCrowdStatus(jwt),
  toggleRushMode: (data: { enabled: boolean; buffer_min?: number }, jwt: string) =>
    api.toggleRushMode(data, jwt),
  pauseOrders: (data: { duration_min: number }, jwt: string) =>
    api.pauseOrders(data, jwt),
  getStationLoads: (jwt: string) => api.getStationLoads(jwt),
  verifyCash: (data: { order_id: string }, jwt: string) =>
    api.verifyCashPayment(data, jwt),
  updateOrderStatus: (orderId: string, data: { new_status: string }, jwt: string) =>
    api.updateOrderStatus(orderId, data, jwt),
  clearTable: (tableId: number, jwt: string) => api.clearTable(tableId, jwt),
  createDish: (data: unknown, jwt: string) => api.createDish(data, jwt),
  updateDish: (dishId: string, data: unknown, jwt: string) =>
    api.updateDish(dishId, data, jwt),
  deleteDish: (dishId: string, jwt: string) => api.deleteDish(dishId, jwt),
  uploadDishPhoto: (dishId: string, file: File, jwt: string) =>
    api.uploadDishPhoto(dishId, file, jwt),
  generate3DModel: (dishId: string, jwt: string) =>
    api.generate3DModel(dishId, jwt),
  get3DModelStatus: (taskId: string) => api.get3DModelStatus(taskId),
  getDish3DModel: (dishId: string) => api.getDish3DModel(dishId),
};


// =====================================================================
// NEW: Billing, Analytics, CRM, Super Admin API Methods
// =====================================================================

const BILLING_BASE = getApiHost();

export const billingApi = {
  generateInvoice: (orderId: string) =>
    fetch(`${BILLING_BASE}/api/v1/billing/generate-invoice`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ order_id: orderId }),
    }).then((r) => r.json()),

  getUPIQR: (invoiceId: string) =>
    fetch(`${BILLING_BASE}/api/v1/billing/upi-qr/${invoiceId}`).then((r) =>
      r.json()
    ),

  splitBill: (invoiceId: string, splitType: string, numPeople?: number, splits?: unknown[]) =>
    fetch(`${BILLING_BASE}/api/v1/billing/split-bill`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        invoice_id: invoiceId,
        split_type: splitType,
        num_people: numPeople,
        splits,
      }),
    }).then((r) => r.json()),

  getReceipt: (invoiceId: string) =>
    fetch(`${BILLING_BASE}/api/v1/billing/receipt/${invoiceId}`).then((r) =>
      r.json()
    ),
};

export const analyticsApi = {
  getDashboard: () =>
    fetch(`${BILLING_BASE}/api/v1/analytics/dashboard`).then((r) => r.json()),

  getDemandForecast: (daysBack = 30) =>
    fetch(`${BILLING_BASE}/api/v1/analytics/demand-forecast?days_back=${daysBack}`).then((r) =>
      r.json()
    ),

  getMargins: () =>
    fetch(`${BILLING_BASE}/api/v1/analytics/margins`).then((r) => r.json()),

  getARConversion: () =>
    fetch(`${BILLING_BASE}/api/v1/analytics/ar-conversion`).then((r) =>
      r.json()
    ),

  getUpsellCombos: () =>
    fetch(`${BILLING_BASE}/api/v1/analytics/upsell-combos`).then((r) =>
      r.json()
    ),
};

export const crmApi = {
  getCustomers: (page = 1, perPage = 20, vipFilter?: string, search?: string) => {
    const params = new URLSearchParams({ page: String(page), per_page: String(perPage) });
    if (vipFilter) params.set("vip_filter", vipFilter);
    if (search) params.set("search", search);
    return fetch(`${BILLING_BASE}/api/v1/crm/customers?${params}`).then((r) =>
      r.json()
    );
  },

  getStats: () =>
    fetch(`${BILLING_BASE}/api/v1/crm/stats`).then((r) => r.json()),

  exportCSV: (vipFilter?: string) => {
    const params = vipFilter ? `?vip_filter=${vipFilter}` : "";
    return fetch(`${BILLING_BASE}/api/v1/crm/export${params}`).then((r) =>
      r.text()
    );
  },
};

export const superAdminApi = {
  getMetrics: () =>
    fetch(`${BILLING_BASE}/api/v1/super-admin/metrics`).then((r) => r.json()),

  getTenants: (page = 1, statusFilter?: string, search?: string) => {
    const params = new URLSearchParams({ page: String(page) });
    if (statusFilter) params.set("status_filter", statusFilter);
    if (search) params.set("search", search);
    return fetch(`${BILLING_BASE}/api/v1/super-admin/tenants?${params}`).then(
      (r) => r.json()
    );
  },

  getTenantDetail: (tenantId: string) =>
    fetch(`${BILLING_BASE}/api/v1/super-admin/tenants/${tenantId}`).then((r) =>
      r.json()
    ),

  suspendTenant: (tenantId: string) =>
    fetch(`${BILLING_BASE}/api/v1/super-admin/tenants/${tenantId}/suspend`, {
      method: "POST",
    }).then((r) => r.json()),

  reactivateTenant: (tenantId: string) =>
    fetch(`${BILLING_BASE}/api/v1/super-admin/tenants/${tenantId}/reactivate`, {
      method: "POST",
    }).then((r) => r.json()),

  getAIHealth: () =>
    fetch(`${BILLING_BASE}/api/v1/super-admin/ai-health`).then((r) =>
      r.json()
    ),
};


export const settingsApi = {
  getBankingSettings: (token?: string) =>
    fetch(`${BILLING_BASE}/api/v1/payments/settings/banking`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }).then((r) => r.json()),

  saveBankingSettings: (data: any, token?: string) =>
    fetch(`${BILLING_BASE}/api/v1/payments/settings/banking`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(data),
    }).then((r) => r.json()),
};

export const tableLockApi = {
  lockTable: (tableId: number, sessionId: string, customerName = "Guest", durationSeconds = 300) =>
    fetch(`${BILLING_BASE}/api/v1/admin/tables/${tableId}/lock`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ session_id: sessionId, customer_name: customerName, duration_seconds: durationSeconds }),
    }).then((r) => r.json()),

  unlockTable: (tableId: number, sessionId?: string, force = false) =>
    fetch(`${BILLING_BASE}/api/v1/admin/tables/${tableId}/unlock`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ session_id: sessionId, force }),
    }).then((r) => r.json()),

  markCleaned: (tableId: number, token?: string) =>
    fetch(`${BILLING_BASE}/api/v1/admin/tables/${tableId}/mark-cleaned`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }).then((r) => r.json()),
};
