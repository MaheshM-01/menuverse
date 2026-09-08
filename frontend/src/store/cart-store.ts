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
  items: CartItem[];
  running_total: number;

  addItem: (item: Omit<CartItem, "quantity">) => void;
  removeItem: (dishId: string) => void;
  updateQuantity: (dishId: string, quantity: number) => void;
  updateNotes: (dishId: string, notes: string) => void;
  clearCart: () => void;
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      running_total: 0,

      addItem: (item) => {
        const { items } = get();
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
        set({ items: updated, running_total: total });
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
