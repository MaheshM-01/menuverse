/**
 * Admin Store — persisted to localStorage.
 */

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { TableStatus } from "../lib/types";

interface AdminState {
  jwt: string | null;
  admin_name: string | null;
  role: string | null;
  tenant_id: string | null;
  tenant_slug: string | null;
  tenant_name: string | null;
  isAuthenticated: boolean;
  floor_plan: TableStatus[];

  setAuth: (data: {
    jwt: string;
    admin_name: string;
    role: string;
    tenant_id?: string | null;
    tenant_slug?: string | null;
    tenant_name?: string | null;
  }) => void;
  setFloorPlan: (tables: TableStatus[]) => void;
  updateTableStatus: (
    tableId: number,
    status: string,
    customerName?: string
  ) => void;
  logout: () => void;
}

export const useAdminStore = create<AdminState>()(
  persist(
    (set, get) => ({
      jwt: null,
      admin_name: null,
      role: null,
      tenant_id: null,
      tenant_slug: null,
      tenant_name: null,
      isAuthenticated: false,
      floor_plan: [],

      setAuth: (data) =>
        set({
          jwt: data.jwt,
          admin_name: data.admin_name,
          role: data.role,
          tenant_id: data.tenant_id || null,
          tenant_slug: data.tenant_slug || null,
          tenant_name: data.tenant_name || null,
          isAuthenticated: true,
        }),

      setFloorPlan: (tables) => set({ floor_plan: tables }),

      updateTableStatus: (tableId, status, customerName) => {
        const updated = get().floor_plan.map((t) =>
          t.table_id === tableId
            ? {
                ...t,
                status: status as TableStatus["status"],
                customer_name:
                  customerName !== undefined ? customerName : t.customer_name,
              }
            : t
        );
        set({ floor_plan: updated });
      },

      logout: () =>
        set({
          jwt: null,
          admin_name: null,
          role: null,
          tenant_id: null,
          tenant_slug: null,
          tenant_name: null,
          isAuthenticated: false,
          floor_plan: [],
        }),
    }),
    {
      name: "restaurant_admin_auth",
      onRehydrateStorage: () => (state) => {
        if (state && state.jwt && !state.tenant_slug) {
          try {
            const payload = JSON.parse(atob(state.jwt.split(".")[1]));
            if (payload?.tenant_slug) state.tenant_slug = payload.tenant_slug;
            if (payload?.tenant_id) state.tenant_id = payload.tenant_id;
            if (payload?.tenant_name) state.tenant_name = payload.tenant_name;
          } catch {}
        }
      },
    }
  )
);
