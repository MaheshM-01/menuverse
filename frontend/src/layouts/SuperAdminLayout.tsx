/**
 * SuperAdminLayout — Protective layout wrapper for CEO Command Center (/super-admin).
 * Guards access using useSuperAdminStore. Redirects unauthenticated users to /super-admin/login.
 * ISOLATED LAYOUT — Does NOT touch AdminLayout or StaffLayout.
 */

import { useEffect } from "react";
import { Outlet, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Crown, LogOut, ShieldAlert, Sparkles, Building2 } from "lucide-react";
import { useSuperAdminStore } from "../store/super-admin-store";

export default function SuperAdminLayout() {
  const navigate = useNavigate();
  const { isAuthenticated, adminName, email, clearSuperAdminSession } =
    useSuperAdminStore();

  useEffect(() => {
    if (!isAuthenticated) {
      navigate("/super-admin/login", { replace: true });
    }
  }, [isAuthenticated, navigate]);

  const handleLogout = () => {
    clearSuperAdminSession();
    navigate("/super-admin/login", { replace: true });
  };

  if (!isAuthenticated) return null;

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--color-bg-primary)]">
      {/* CEO Super Admin Header */}
      <header className="sticky top-0 z-30 glass border-b border-amber-500/20 bg-gradient-to-r from-amber-950/40 via-purple-950/40 to-black">
        <div className="px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: "12px",
                background: "linear-gradient(135deg, #f59e0b, #ef4444)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: "0 4px 12px rgba(245,158,11,0.3)",
              }}
            >
              <Crown size={22} className="text-white" />
            </div>
            <div>
              <h1 className="text-sm font-extrabold text-amber-300 flex items-center gap-1.5">
                CEO Command Center
                <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] border border-amber-500/30 uppercase font-bold">
                  Super Admin
                </span>
              </h1>
              <p className="text-xs text-gray-400">
                Logged in as: <strong className="text-white">{adminName || "MenuKit CEO"}</strong> ({email})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate("/admin/login")}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs font-semibold text-gray-300 hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Building2 size={14} className="text-purple-400" />
              Switch to Restaurant Admin
            </button>

            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500/10 border border-red-500/20 text-red-300 hover:bg-red-500/20 text-xs font-semibold cursor-pointer transition-colors"
            >
              <LogOut size={15} />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  );
}
