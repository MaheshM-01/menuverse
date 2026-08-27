/**
 * StaffLayout — Layout wrapper for staff-only pages.
 * Guards access to staff role only. Redirects non-staff to /staff/login.
 * ISOLATED LAYOUT — Does NOT modify AdminLayout.
 */

import { useEffect } from "react";
import { Outlet, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ChefHat, LogOut, UtensilsCrossed } from "lucide-react";
import { useStaffStore } from "../store/staff-store";

export default function StaffLayout() {
  const navigate = useNavigate();
  const { isAuthenticated, staffName, tenantName, clearStaffSession } =
    useStaffStore();

  useEffect(() => {
    if (!isAuthenticated) {
      navigate("/staff/login", { replace: true });
    }
  }, [isAuthenticated, navigate]);

  const handleLogout = () => {
    clearStaffSession();
    navigate("/staff/login", { replace: true });
  };

  if (!isAuthenticated) return null;

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--color-bg-primary)]">
      {/* Staff Header */}
      <header className="sticky top-0 z-30 glass border-b border-[var(--color-border)]">
        <div className="px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: "10px",
                background: "linear-gradient(135deg, #10b981, #14b8a6)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <ChefHat size={20} className="text-white" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-emerald-300">
                {tenantName || "Restaurant"} — Menu Editor
              </h1>
              <p className="text-xs text-gray-400">
                Staff: {staffName || "Staff"}
              </p>
            </div>
          </div>

          <button
            onClick={handleLogout}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-white/5 text-gray-400 hover:text-white text-xs cursor-pointer transition-colors"
          >
            <LogOut size={16} />
            Logout
          </button>
        </div>
      </header>

      {/* Content */}
      <main className="flex-1 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  );
}
