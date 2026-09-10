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
  destination: string | null;
  qr_mode: "DINE" | "ROOM" | "ZONE" | "TAKEAWAY" | string | null;
  order_mode: "DINE_IN" | "TAKEAWAY" | "PRE_BOOKING" | string | null;
  tenant_slug: string | null;
  tenant_name: string | null;
  isRegistered: boolean;
  is_phone_verified: boolean;
  table_pin_token: string | null;
  claim_code: string | null;
  active_order_id: string | null;

  setSession: (data: {
    customer_id: string;
    session_token?: string | null;
    device_token?: string | null;
    name: string;
    phone_number?: string | null;
    table_id?: number | null;
    destination?: string | null;
    qr_mode?: string | null;
    order_mode?: string | null;
    tenant_slug?: string;
    tenant_name?: string;
    is_phone_verified?: boolean;
  }) => void;
  setTableId: (tableId: number | null) => void;
  setDestination: (destination: string | null, qrMode?: string | null) => void;
  setOrderMode: (mode: string | null) => void;
  setActiveOrderId: (orderId: string | null) => void;
  setTablePinToken: (token: string | null) => void;
  setPhoneVerified: (phone: string, customerId?: string) => void;
  setClaimCode: (code: string | null) => void;
  clearSession: () => void;
}

export const getTabSessionToken = (): string => {
  if (typeof window === "undefined") return "server_tab_session";
  let tabToken = sessionStorage.getItem("menukit_tab_token");
  if (!tabToken) {
    tabToken = `tab-${Math.random().toString(36).substring(2, 11)}-${Date.now()}`;
    sessionStorage.setItem("menukit_tab_token", tabToken);
  }
  return tabToken;
};

export const useSessionStore = create<SessionState>()(
  persist(
    (set) => ({
      customer_id: null,
      session_token: null,
      device_token: null,
      name: null,
      phone_number: null,
      table_id: null,
      destination: null,
      qr_mode: "DINE",
      order_mode: "DINE_IN",
      tenant_slug: null,
      tenant_name: null,
      isRegistered: false,
      is_phone_verified: false,
      table_pin_token: null,
      claim_code: null,
      active_order_id: null,

      setSession: (data) =>
        set({
          customer_id: data.customer_id,
          session_token: data.session_token || null,
          device_token: data.device_token || null,
          name: data.name,
          phone_number: data.phone_number || null,
          table_id: data.table_id ?? null,
          destination: data.destination || null,
          qr_mode: data.qr_mode || (data.destination ? "ROOM" : "DINE"),
          order_mode: data.order_mode || "DINE_IN",
          tenant_slug: data.tenant_slug || null,
          tenant_name: data.tenant_name || null,
          isRegistered: true,
          is_phone_verified: data.is_phone_verified ?? false,
        }),

      setTableId: (tableId) => set({ table_id: tableId }),

      setDestination: (dest, qrMode) =>
        set({
          destination: dest,
          qr_mode: qrMode || (dest ? "ROOM" : "DINE"),
        }),

      setOrderMode: (mode) => set({ order_mode: mode }),

      setActiveOrderId: (orderId) => set({ active_order_id: orderId }),

      setTablePinToken: (token) => {
        if (typeof window !== "undefined") {
          if (token) {
            sessionStorage.setItem("menukit_table_pin_token", token);
          } else {
            sessionStorage.removeItem("menukit_table_pin_token");
          }
        }
        set({ table_pin_token: token });
      },

      setPhoneVerified: (phone, customerId) =>
        set((state) => ({
          is_phone_verified: true,
          phone_number: phone,
          customer_id: customerId || state.customer_id,
        })),

      setClaimCode: (code) => {
        if (typeof window !== "undefined") {
          if (code) {
            sessionStorage.setItem("menukit_claim_code", code);
          } else {
            sessionStorage.removeItem("menukit_claim_code");
          }
        }
        set({ claim_code: code });
      },

      clearSession: () => {
        if (typeof window !== "undefined") {
          sessionStorage.removeItem("menukit_table_pin_token");
          sessionStorage.removeItem("menukit_claim_code");
        }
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
          is_phone_verified: false,
          table_pin_token: null,
          claim_code: null,
          active_order_id: null,
        });
      },
    }),
    {
      name: "restaurant_customer_session",
    }
  )
);
