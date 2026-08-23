/**
 * Customer Session Store — persisted to localStorage.
 * Now includes tenant context (slug, name) for multi-tenant support.
 */

import { create } from "zustand";
import { persist } from "zustand/middleware";

interface SessionState {
  customer_id: string | null;
  name: string | null;
  phone_number: string | null;
  table_id: number | null;
  tenant_slug: string | null;
  tenant_name: string | null;
  isRegistered: boolean;
  active_order_id: string | null;

  setSession: (data: {
    customer_id: string;
    name: string;
    phone_number?: string | null;
    table_id: number;
    tenant_slug?: string;
    tenant_name?: string;
  }) => void;
  setActiveOrderId: (orderId: string | null) => void;
  clearSession: () => void;
}

export const useSessionStore = create<SessionState>()(
  persist(
    (set) => ({
      customer_id: null,
      name: null,
      phone_number: null,
      table_id: null,
      tenant_slug: null,
      tenant_name: null,
      isRegistered: false,
      active_order_id: null,

      setSession: (data) =>
        set({
          customer_id: data.customer_id,
          name: data.name,
          phone_number: data.phone_number || null,
          table_id: data.table_id,
          tenant_slug: data.tenant_slug || null,
          tenant_name: data.tenant_name || null,
          isRegistered: true,
        }),

      setActiveOrderId: (orderId) => set({ active_order_id: orderId }),

      clearSession: () =>
        set({
          customer_id: null,
          name: null,
          phone_number: null,
          table_id: null,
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

