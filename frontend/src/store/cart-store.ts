/**
 * Cart Store — persisted to localStorage.
 */

import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface CartItem {
  dish_id: string;
  name: string;
  price: number;
  quantity: number;
  special_notes?: string;
  notes?: string;
  is_veg: boolean;
}

interface CartState {
  tenant_slug: string | null;
  items: CartItem[];
  running_total: number;

  setTenantSlug: (slug: string) => void;
  addItem: (item: Omit<CartItem, "quantity">, tenantSlug?: string) => void;
  removeItem: (dishId: string) => void;
  updateQuantity: (dishId: string, quantity: number) => void;
  updateNotes: (dishId: string, notes: string) => void;
  clearCart: () => void;
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      tenant_slug: null,
      items: [],
      running_total: 0,

      setTenantSlug: (slug: string) => {
        const currentSlug = get().tenant_slug;
        if (currentSlug && currentSlug !== slug) {
          // Changed tenant — clear cart to prevent cross-tenant ordering bleed
          set({ tenant_slug: slug, items: [], running_total: 0 });
        } else {
          set({ tenant_slug: slug });
        }
      },

      addItem: (item, tenantSlug) => {
        const { items, tenant_slug: currentSlug } = get();

        // If a tenantSlug is specified and differs from current tenant, reset cart
        if (tenantSlug && currentSlug && currentSlug !== tenantSlug) {
          const updated = [{ ...item, quantity: 1 }];
          const total = item.price;
          set({ tenant_slug: tenantSlug, items: updated, running_total: total });
          return;
        }

        const effectiveSlug = tenantSlug || currentSlug;
        const existing = items.find((i) => i.dish_id === item.dish_id);
        let updated: CartItem[];

        if (existing) {
          updated = items.map((i) =>
            i.dish_id === item.dish_id
              ? { ...i, quantity: i.quantity + 1 }
              : i
          );
        } else {
          updated = [...items, { ...item, quantity: 1 }];
        }

        const total = updated.reduce((sum, i) => sum + i.price * i.quantity, 0);
        set({ tenant_slug: effectiveSlug, items: updated, running_total: total });
      },

      removeItem: (dishId) => {
        const updated = get().items.filter((i) => i.dish_id !== dishId);
        const total = updated.reduce((sum, i) => sum + i.price * i.quantity, 0);
        set({ items: updated, running_total: total });
      },

      updateQuantity: (dishId, quantity) => {
        if (quantity <= 0) {
          get().removeItem(dishId);
          return;
        }
        const updated = get().items.map((i) =>
          i.dish_id === dishId ? { ...i, quantity } : i
        );
        const total = updated.reduce((sum, i) => sum + i.price * i.quantity, 0);
        set({ items: updated, running_total: total });
      },

      updateNotes: (dishId, notes) => {
        set({
          items: get().items.map((i) =>
            i.dish_id === dishId ? { ...i, special_notes: notes } : i
          ),
        });
      },

      clearCart: () => set({ items: [], running_total: 0 }),
    }),
    {
      name: "restaurant_cart",
    }
  )
);
