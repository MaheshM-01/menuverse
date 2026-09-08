/**
 * Customer Session Store — persisted to localStorage.
 * Now includes tenant context (slug, name) and order_mode for multi-tenant support.
 */

import { create } from "zustand";
import { persist } from "zustand/middleware";

interface SessionState {
  customer_id: string | null;
  session_token: string | null;
  device_token: string | null;
  name: string | null;
  phone_number: string | null;
  table_id: number | null;
  order_mode: "DINE_IN" | "TAKEAWAY" | "PRE_BOOKING" | string | null;
  tenant_slug: string | null;
  tenant_name: string | null;
  isRegistered: boolean;
  active_order_id: string | null;

  setSession: (data: {
    customer_id: string;
    session_token?: string | null;
    device_token?: string | null;
    name: string;
    phone_number?: string | null;
    table_id?: number | null;
    order_mode?: string | null;
    tenant_slug?: string;
    tenant_name?: string;
  }) => void;
  setTableId: (tableId: number | null) => void;
  setOrderMode: (mode: string | null) => void;
  setActiveOrderId: (orderId: string | null) => void;
  clearSession: () => void;
}

export const useSessionStore = create<SessionState>()(
  persist(
    (set) => ({
      customer_id: null,
      session_token: null,
      device_token: null,
      name: null,
      phone_number: null,
      table_id: null,
      order_mode: "DINE_IN",
      tenant_slug: null,
      tenant_name: null,
      isRegistered: false,
      active_order_id: null,

      setSession: (data) =>
        set({
          customer_id: data.customer_id,
          session_token: data.session_token || null,
          device_token: data.device_token || null,
          name: data.name,
          phone_number: data.phone_number || null,
          table_id: data.table_id ?? null,
          order_mode: data.order_mode || "DINE_IN",
          tenant_slug: data.tenant_slug || null,
          tenant_name: data.tenant_name || null,
          isRegistered: true,
        }),

      setTableId: (tableId) => set({ table_id: tableId }),

      setOrderMode: (mode) => set({ order_mode: mode }),

      setActiveOrderId: (orderId) => set({ active_order_id: orderId }),

      clearSession: () =>
        set({
          customer_id: null,
          session_token: null,
          device_token: null,
          name: null,
          phone_number: null,
          table_id: null,
          order_mode: null,
          tenant_slug: null,
          tenant_name: null,
          isRegistered: false,
          active_order_id: null,
        }),
    }),
    {
      name: "restaurant_customer_session",
    }
  )
);
