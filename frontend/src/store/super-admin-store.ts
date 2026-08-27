/**
 * Super Admin Store — Zustand state management for CEO / Platform Administrator.
 * ISOLATED STORE — separate from admin-store and staff-store.
 */

import { create } from "zustand";
import { persist } from "zustand/middleware";

interface SuperAdminState {
  isAuthenticated: boolean;
  accessToken: string | null;
  adminName: string | null;
  email: string | null;
  role: string | null;
  setSuperAdminSession: (data: {
    accessToken: string;
    adminName: string;
    email: string;
    role?: string;
  }) => void;
  clearSuperAdminSession: () => void;
}

export const useSuperAdminStore = create<SuperAdminState>()(
  persist(
    (set) => ({
      isAuthenticated: false,
      accessToken: null,
      adminName: null,
      email: null,
      role: null,
      setSuperAdminSession: (data) =>
        set({
          isAuthenticated: true,
          accessToken: data.accessToken,
          adminName: data.adminName,
          email: data.email,
          role: data.role || "super_admin",
        }),
      clearSuperAdminSession: () =>
        set({
          isAuthenticated: false,
          accessToken: null,
          adminName: null,
          email: null,
          role: null,
        }),
    }),
    {
      name: "super-admin-auth-storage",
    }
  )
);
