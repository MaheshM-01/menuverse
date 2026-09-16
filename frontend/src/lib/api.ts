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

export const getCurrentTenantSlug = (): string | null => {
  if (typeof window === "undefined") return null;
  // 1. From path /r/:slug/...
  const pathMatch = window.location.pathname.match(/\/r\/([^\/]+)/);
  if (pathMatch && pathMatch[1]) return pathMatch[1];

  // 2. From Customer Session Store
  try {
    const custRaw = localStorage.getItem("restaurant_customer_session");
    if (custRaw) {
      const parsed = JSON.parse(custRaw);
      if (parsed?.state?.tenant_slug) return parsed.state.tenant_slug;
    }
  } catch {}

  // 3. From Admin Auth Store
  try {
    const adminRaw = localStorage.getItem("restaurant_admin_auth");
    if (adminRaw) {
      const parsed = JSON.parse(adminRaw);
      if (parsed?.state?.tenant_slug) return parsed.state.tenant_slug;
      if (parsed?.state?.jwt) {
        try {
          const payload = JSON.parse(atob(parsed.state.jwt.split(".")[1]));
          if (payload?.tenant_slug) return payload.tenant_slug;
        } catch {}
      }
    }
  } catch {}

  return "hot-chill-resto";
};

export const getCurrentAdminToken = (): string | null => {
  if (typeof window === "undefined") return null;
  try {
    const adminRaw = localStorage.getItem("restaurant_admin_auth");
    if (adminRaw) {
      const parsed = JSON.parse(adminRaw);
      if (parsed?.state?.jwt) return parsed.state.jwt;
    }
  } catch {}
  return null;
};

class ApiClient {
  public async request<T>(
    endpoint: string,
    options: RequestInit = {},
    jwtToken?: string,
    retries = 2
  ): Promise<T> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...(options.headers as Record<string, string>),
    };

    // Auto-inject tenant context if not explicitly set
    if (!headers["X-Tenant-Slug"]) {
      const activeSlug = getCurrentTenantSlug();
      if (activeSlug) {
        headers["X-Tenant-Slug"] = activeSlug;
      }
    }

    // Auto-inject auth if not explicitly provided
    if (jwtToken) {
      headers["Authorization"] = `Bearer ${jwtToken}`;
    } else if (!headers["Authorization"]) {
      const adminJwt = getCurrentAdminToken();
      if (adminJwt) {
        headers["Authorization"] = `Bearer ${adminJwt}`;
      }
    }

    // Auto-inject table PIN token from sessionStorage
    if (!headers["X-Table-PIN-Token"] && typeof window !== "undefined") {
      const pinToken = sessionStorage.getItem("menukit_table_pin_token");
      if (pinToken) {
        headers["X-Table-PIN-Token"] = pinToken;
      }
    }

    // Auto-inject customer session token from localStorage
    if (!headers["X-Session-Token"] && typeof window !== "undefined") {
      try {
        const custRaw = localStorage.getItem("restaurant_customer_session");
        if (custRaw) {
          const parsed = JSON.parse(custRaw);
          if (parsed?.state?.session_token) {
            headers["X-Session-Token"] = parsed.state.session_token;
          }
        }
      } catch {}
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
  async getMenu(slug?: string) {
    const activeSlug = slug || getCurrentTenantSlug();
    const query = activeSlug ? `?tenant_slug=${encodeURIComponent(activeSlug)}` : "";
    return this.request(`/menu${query}`, {
      headers: activeSlug ? { "X-Tenant-Slug": activeSlug } : {},
    });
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

  async checkoutOrder(data: { customer_id: string; table_id: number; items: unknown[]; customer_name?: string; customer_phone?: string; qr_mode?: string; destination?: string }) {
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

  async chargeRoomFolio(data: { order_id: string; customer_id?: string; room_number?: string }) {
    return this.request<{
      status: string;
      payment_id: string;
      order_id: string;
      amount: number;
      room_number: string;
      message: string;
    }>("/payments/charge-room-folio", {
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

  async getFloorPlan(jwt?: string) {
    try {
      const res: any = await this.request("/admin/tables/floor/status", {}, jwt);
      if (Array.isArray(res)) return res;
      if (res && Array.isArray(res.tables)) return res.tables;
      return [];
    } catch {
      try {
        const res2: any = await this.request("/admin/floor-plan", {}, jwt);
        if (Array.isArray(res2)) return res2;
        if (res2 && Array.isArray(res2.tables)) return res2.tables;
        return [];
      } catch {
        return [];
      }
    }
  }

  async addTable(data: { label: string; table_name?: string; capacity?: number }, jwt?: string) {
    return this.request("/admin/tables", {
      method: "POST",
      body: JSON.stringify(data),
    }, jwt);
  }

  async updateTable(tableId: number, data: { label?: string; table_name?: string; capacity?: number }, jwt?: string) {
    return this.request(`/admin/tables/${tableId}`, {
      method: "PUT",
      body: JSON.stringify(data),
    }, jwt);
  }

  async deleteTable(tableId: number, jwt?: string) {
    return this.request(`/admin/tables/${tableId}`, {
      method: "DELETE",
    }, jwt);
  }

  async regenerateTableQr(tableId: number, jwt?: string) {
    return this.request(`/admin/tables/${tableId}/regenerate-qr`, {
      method: "POST",
    }, jwt);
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
  getMenu: (slug?: string) => api.getMenu(slug),
};

export const customerApi = {
  onboard: (data: { name: string; phone_number?: string; table_id?: number; order_mode?: string; device_token?: string }) =>
    api.onboardCustomer(data),
  getMe: (sessionToken: string) =>
    api.request("/customers/me", {
      headers: { "X-Session-Token": sessionToken },
    }),
  getBill: (sessionToken: string) =>
    api.request("/customers/me/bill", {
      headers: { "X-Session-Token": sessionToken },
    }),
  verifyTablePin: (tableId: number, pin: string, sessionToken: string) =>
    api.request<{ pin_token: string; table_id: number; expires_in: number; pin_epoch: number }>(
      "/customers/table/verify-pin",
      {
        method: "POST",
        body: JSON.stringify({ table_id: tableId, pin, session_token: sessionToken }),
      }
    ),
  sendOtp: (phone: string, tableId: number, sessionToken: string, channel = "WHATSAPP") =>
    api.request<{ status: string; phone: string; channel: string; cooldown_seconds: number; expires_in_seconds: number; message: string; mock_code?: string }>(
      "/customers/otp/send",
      {
        method: "POST",
        body: JSON.stringify({ phone, table_id: tableId, session_token: sessionToken, channel }),
      }
    ),
  verifyOtp: (phone: string, otp: string, tableId: number, sessionToken: string, name?: string, consentSaveContact = false) =>
    api.request<{ customer_id: string; session_token: string; name: string; phone: string; is_verified: boolean; active_order_resumed: boolean; migrated_orders_count: number }>(
      "/customers/otp/verify",
      {
        method: "POST",
        body: JSON.stringify({
          phone,
          otp,
          table_id: tableId,
          session_token: sessionToken,
          name,
          consent_save_contact: consentSaveContact,
        }),
      }
    ),
  recoverByClaimCode: (tableId: number, claimCode: string, sessionToken: string) =>
    api.request<{ order_id: string; customer_id: string; table_id: number; claim_code: string; total_amount: number; status: string }>(
      "/customers/recover-by-claim-code",
      {
        method: "POST",
        body: JSON.stringify({ table_id: tableId, claim_code: claimCode, session_token: sessionToken }),
      }
    ),
};

export const orderApi = {
  checkout: (data: { customer_id: string; table_id: number; items: unknown[]; customer_name?: string; customer_phone?: string; qr_mode?: string; destination?: string }) =>
    api.checkoutOrder(data),
  addItems: (orderId: string, data: { customer_id: string; items: unknown[] }) =>
    api.appendOrder(orderId, data),
  track: (orderId: string) => api.trackOrder(orderId),
  getMyActive: (sessionToken?: string, customerId?: string) => {
    const params = new URLSearchParams();
    if (sessionToken) params.set("session_token", sessionToken);
    if (customerId) params.set("customer_id", customerId);
    return api.request(`/orders/my-active?${params}`, {
      headers: sessionToken ? { "X-Session-Token": sessionToken } : {},
    });
  },
  getActiveTableOrder: (tableId: number) => api.getActiveTableOrder(tableId),
  getPendingApprovals: () => api.request<any[]>("/orders/pending-approvals"),
  approve: (orderId: string) =>
    api.request<any>(`/orders/${orderId}/approve`, { method: "POST" }),
  reject: (orderId: string, reason = "EMPTY_TABLE") =>
    api.request<any>(`/orders/${orderId}/reject`, {
      method: "POST",
      body: JSON.stringify({ reason }),
    }),
};

export const tableApi = {
  resolveQr: (qrToken: string, sig?: string) => {
    const query = sig ? `?sig=${encodeURIComponent(sig)}` : "";
    return api.request(`/admin/tables/public/qr/resolve/${qrToken}${query}`);
  },
};

export const recommendationApi = {
  get: (dishId: string) => api.getRecommendations(dishId),
};

export const paymentApi = {
  createIntent: (data: { order_id: string; customer_id?: string; payment_method?: string }) => api.createPaymentIntent(data),
  requestCash: (data: { order_id: string; customer_id?: string }) =>
    api.requestCashPayment(data),
  chargeRoomFolio: (data: { order_id: string; customer_id?: string; room_number?: string }) =>
    api.chargeRoomFolio(data),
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
  getFloorPlan: (jwt?: string) => api.getFloorPlan(jwt),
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
  addTable: (data: { label: string; table_name?: string; capacity?: number }, jwt?: string) =>
    api.addTable(data, jwt),
  updateTable: (tableId: number, data: { label?: string; table_name?: string; capacity?: number }, jwt?: string) =>
    api.updateTable(tableId, data, jwt),
  deleteTable: (tableId: number, jwt?: string) =>
    api.deleteTable(tableId, jwt),
  regenerateTableQr: (tableId: number, jwt?: string) =>
    api.regenerateTableQr(tableId, jwt),
};


// =====================================================================
// NEW: Billing, Analytics, CRM, Super Admin API Methods
// =====================================================================

const BILLING_BASE = getApiHost();

export const billingApi = {
  generateInvoice: (orderId: string) =>
    api.request("/billing/generate-invoice", {
      method: "POST",
      body: JSON.stringify({ order_id: orderId }),
    }),

  getUPIQR: (invoiceId: string) =>
    api.request(`/billing/upi-qr/${invoiceId}`),

  splitBill: (invoiceId: string, splitType: string, numPeople?: number, splits?: unknown[]) =>
    api.request("/billing/split-bill", {
      method: "POST",
      body: JSON.stringify({
        invoice_id: invoiceId,
        split_type: splitType,
        num_people: numPeople,
        splits,
      }),
    }),

  getReceipt: (invoiceId: string) =>
    api.request(`/billing/receipt/${invoiceId}`),
};

export const analyticsApi = {
  getDashboard: () =>
    api.request("/analytics/dashboard"),

  getDemandForecast: (daysBack = 30) =>
    api.request(`/analytics/demand-forecast?days_back=${daysBack}`),

  getMargins: () =>
    api.request("/analytics/margins"),

  getARConversion: () =>
    api.request("/analytics/ar-conversion"),

  getUpsellCombos: () =>
    api.request("/analytics/upsell-combos"),
};

export const crmApi = {
  getCustomers: (page = 1, perPage = 20, vipFilter?: string, search?: string) => {
    const params = new URLSearchParams({ page: String(page), per_page: String(perPage) });
    if (vipFilter) params.set("vip_filter", vipFilter);
    if (search) params.set("search", search);
    return api.request(`/crm/customers?${params}`);
  },

  getStats: () =>
    api.request("/crm/stats"),

  exportCSV: (vipFilter?: string) => {
    const params = vipFilter ? `?vip_filter=${vipFilter}` : "";
    const activeSlug = getCurrentTenantSlug();
    const headers: Record<string, string> = activeSlug ? { "X-Tenant-Slug": activeSlug } : {};
    const adminToken = getCurrentAdminToken();
    if (adminToken) headers["Authorization"] = `Bearer ${adminToken}`;
    return fetch(`${getApiBase()}/crm/export${params}`, { headers }).then((r) => r.text());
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
    api.request(`/admin/tables/${tableId}/lock`, {
      method: "POST",
      body: JSON.stringify({ session_id: sessionId, customer_name: customerName, duration_seconds: durationSeconds }),
    }),

  unlockTable: (tableId: number, sessionId?: string, force = false) =>
    api.request(`/admin/tables/${tableId}/unlock`, {
      method: "POST",
      body: JSON.stringify({ session_id: sessionId, force }),
    }),

  markCleaned: (tableId: number, token?: string) =>
    api.request(`/admin/tables/${tableId}/mark-cleaned`, {
      method: "POST",
    }, token),
};

export const inventoryApi = {
  getIngredients: (jwt?: string) =>
    api.request<any[]>("/inventory/ingredients", {}, jwt),
  addStock: (data: any, jwt?: string) =>
    api.request("/inventory/stock/add", {
      method: "POST",
      body: JSON.stringify(data),
    }, jwt),
  bulkInflow: (data: any, jwt?: string) =>
    api.request<{
      status: string;
      vendor_name: string;
      invoice_number: string;
      items_count: number;
      total_inflow_value: number;
      items: any[];
      message: string;
    }>("/inventory/invoices/bulk-inflow", {
      method: "POST",
      body: JSON.stringify(data),
    }, jwt),
  getDailyMargins: (jwt?: string) =>
    api.request<{
      date: string;
      today_revenue: number;
      today_raw_expense: number;
      gross_profit: number;
      gross_margin_percent: number;
      is_profitable: boolean;
    }>("/inventory/ledger/daily-margins", {}, jwt),
  getLowStockAlerts: (jwt?: string) =>
    api.request<any[]>("/inventory/alerts/low-stock", {}, jwt),
  scanInvoiceFile: async (file: File, jwt?: string) => {
    const formData = new FormData();
    formData.append("file", file);
    const host = getApiHost();
    const headers: Record<string, string> = {};
    if (jwt) headers["Authorization"] = `Bearer ${jwt}`;
    const res = await fetch(`${host}/inventory/invoices/scan-file`, {
      method: "POST",
      headers,
      body: formData,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: res.statusText }));
      throw new Error(err.detail || "Failed to scan invoice file");
    }
    return res.json();
  },
  getSampleInvoices: async (jwt?: string) =>
    api.request<{ samples: any[] }>("/inventory/invoices/sample-bills", {}, jwt),
  scanSampleInvoice: async (sampleId: string, jwt?: string) =>
    api.request<any>(`/inventory/invoices/scan-sample/${sampleId}`, { method: "POST" }, jwt),
};

