/**
 * Staff Store — Zustand store for Staff (Menu Editor) authentication.
 * Separate from admin-store to keep isolation.
 */

import { create } from "zustand";
import { persist } from "zustand/middleware";

interface StaffState {
  isAuthenticated: boolean;
  staffId: string | null;
  staffName: string | null;
  role: string | null;
  tenantId: string | null;
  tenantSlug: string | null;
  tenantName: string | null;
  accessToken: string | null;
  setStaffSession: (data: {
    staffId: string;
    staffName: string;
    role: string;
    tenantId: string;
    tenantSlug: string;
    tenantName: string;
    accessToken: string;
  }) => void;
  clearStaffSession: () => void;
}

export const useStaffStore = create<StaffState>()(
  persist(
    (set) => ({
      isAuthenticated: false,
      staffId: null,
      staffName: null,
      role: null,
      tenantId: null,
      tenantSlug: null,
      tenantName: null,
      accessToken: null,
      setStaffSession: (data) =>
        set({
          isAuthenticated: true,
          staffId: data.staffId,
          staffName: data.staffName,
          role: data.role,
          tenantId: data.tenantId,
          tenantSlug: data.tenantSlug,
          tenantName: data.tenantName,
          accessToken: data.accessToken,
        }),
      clearStaffSession: () =>
        set({
          isAuthenticated: false,
          staffId: null,
          staffName: null,
          role: null,
          tenantId: null,
          tenantSlug: null,
          tenantName: null,
          accessToken: null,
        }),
    }),
    {
      name: "staff-auth-storage",
    }
  )
);
