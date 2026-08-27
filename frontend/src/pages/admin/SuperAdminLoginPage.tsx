/**
 * SuperAdminLoginPage — CEO / Platform Owner Login Interface.
 * Gold/Amber themed, calling /api/v1/super-admin/login.
 * ISOLATED PAGE — does not disturb existing admin/staff login pages.
 */

import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Crown, Lock, User, Loader2, AlertCircle, Sparkles, Building2, ChefHat } from "lucide-react";
import { useSuperAdminStore } from "../../store/super-admin-store";
import { getApiHost } from "../../lib/api";

export default function SuperAdminLoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const { setSuperAdminSession } = useSuperAdminStore();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      setError("Please enter username and password");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const res = await fetch(`${getApiHost()}/api/v1/super-admin/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || "Invalid Super Admin credentials");
      }

      const data = await res.json();

      setSuperAdminSession({
        accessToken: data.access_token,
        adminName: data.admin_name,
        email: data.email,
        role: data.role,
      });

      navigate("/super-admin", { replace: true });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Super Admin authentication failed";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh flex items-center justify-center p-4 relative overflow-hidden bg-[var(--color-bg-primary)]">
      {/* Amber/Gold Ambient Glow */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "radial-gradient(circle at 30% 20%, rgba(245,158,11,0.15), transparent 50%), radial-gradient(circle at 70% 80%, rgba(239,68,68,0.1), transparent 50%)",
          zIndex: 0,
        }}
      />

      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-sm z-10"
      >
        <div className="glass rounded-3xl p-8 border border-amber-500/20 shadow-2xl shadow-amber-500/10">
          {/* Header */}
          <div className="text-center mb-8">
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: 0.2, type: "spring", stiffness: 300 }}
              className="w-20 h-20 rounded-2xl bg-gradient-to-tr from-amber-500 via-yellow-500 to-orange-500 p-0.5 mx-auto mb-4 shadow-lg shadow-amber-500/30"
            >
              <div className="w-full h-full bg-[var(--color-bg-primary)] rounded-[14px] flex items-center justify-center">
                <Crown size={38} className="text-amber-400" />
              </div>
            </motion.div>
            <h1 className="text-2xl font-extrabold text-white mb-1">
              Super Admin Portal
            </h1>
            <p className="text-xs text-amber-300/80 flex items-center justify-center gap-1.5 font-medium">
              <Sparkles size={12} className="text-amber-400" />
              MenuKit CEO & Platform Command Center
            </p>
          </div>

          {/* Error Alert */}
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-4 p-3 bg-red-500/10 border border-red-500/30 rounded-xl flex items-start gap-2"
            >
              <AlertCircle size={16} className="text-red-400 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-red-300">{error}</p>
            </motion.div>
          )}

          {/* Login Form */}
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="relative">
              <User
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-amber-400/60"
              />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Super Admin Email / Username"
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-white/5 border border-amber-500/20 text-sm text-white placeholder:text-gray-500 focus:outline-none focus:border-amber-500/60 transition-colors"
                autoComplete="username"
                autoFocus
              />
            </div>

            <div className="relative">
              <Lock
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-amber-400/60"
              />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-white/5 border border-amber-500/20 text-sm text-white placeholder:text-gray-500 focus:outline-none focus:border-amber-500/60 transition-colors"
                autoComplete="current-password"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-600 via-orange-600 to-yellow-600 text-white font-bold text-sm flex items-center justify-center gap-2 hover:from-amber-500 hover:to-yellow-500 transition-all cursor-pointer shadow-lg shadow-amber-500/25 disabled:opacity-50"
            >
              {loading ? (
                <Loader2 size={18} className="animate-spin" />
              ) : (
                <>
                  <Crown size={18} />
                  Sign In as CEO / Super Admin
                </>
              )}
            </button>
          </form>

          {/* Quick Role Switcher Bar */}
          <div className="mt-8 pt-6 border-t border-white/10 text-center space-y-2">
            <p className="text-[11px] text-gray-400 uppercase tracking-wider font-semibold">
              Switch Access Role
            </p>
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                onClick={() => navigate("/admin/login")}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-purple-500/10 border border-purple-500/20 text-purple-300 text-xs hover:bg-purple-500/20 transition-colors cursor-pointer"
              >
                <Building2 size={12} />
                Restaurant Owner
              </button>
              <button
                onClick={() => navigate("/staff/login")}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs hover:bg-emerald-500/20 transition-colors cursor-pointer"
              >
                <ChefHat size={12} />
                Staff Editor
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
