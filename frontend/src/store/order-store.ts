/**
 * Live Order Store — persisted to localStorage.
 */

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { OrderStatusType } from "../lib/types";

interface OrderState {
  tenant_slug: string | null;
  order_id: string | null;
  status: OrderStatusType | null;
  eta_remaining: number | null;
  total_amount: number;
  is_paid: boolean;

  setTenantSlug: (slug: string) => void;
  setOrder: (data: {
    order_id: string;
    status: OrderStatusType;
    eta?: number | null;
    total: number;
    tenant_slug?: string | null;
  }) => void;
  updateStatus: (status: OrderStatusType, eta?: number | null) => void;
  markPaid: () => void;
  clearOrder: () => void;
}

export const useOrderStore = create<OrderState>()(
  persist(
    (set, get) => ({
      tenant_slug: null,
      order_id: null,
      status: null,
      eta_remaining: null,
      total_amount: 0,
      is_paid: false,

      setTenantSlug: (slug: string) => {
        const currentSlug = get().tenant_slug;
        if (currentSlug && currentSlug !== slug) {
          // Changed tenant — clear active order
          set({
            tenant_slug: slug,
            order_id: null,
            status: null,
            eta_remaining: null,
            total_amount: 0,
            is_paid: false,
          });
        } else {
          set({ tenant_slug: slug });
        }
      },

      setOrder: (data) =>
        set({
          tenant_slug: data.tenant_slug || get().tenant_slug,
          order_id: data.order_id,
          status: data.status,
          eta_remaining: data.eta || null,
          total_amount: data.total,
          is_paid: false,
        }),

      updateStatus: (status, eta) =>
        set((state) => ({
          status,
          eta_remaining: eta !== undefined ? eta : state.eta_remaining,
        })),

      markPaid: () => set({ is_paid: true, status: "PAID" }),

      clearOrder: () =>
        set({
          tenant_slug: null,
          order_id: null,
          status: null,
          eta_remaining: null,
          total_amount: 0,
          is_paid: false,
        }),
    }),
    {
      name: "restaurant_active_order",
    }
  )
);
