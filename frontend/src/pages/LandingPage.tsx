/**
 * Screen 1: QR Landing Page & Customer Onboarding
 * URL: /menu?table=4
 * Flow: Splash Animation → Glassmorphism Card → Onboard API → Store Session → Redirect to /customer/menu
 */

import { useState, useEffect } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Utensils, ArrowRight, Loader2, Sparkles, Phone, User } from "lucide-react";
import { customerApi } from "../lib/api";
import { useSessionStore } from "../store/session-store";
import type { CustomerResponse } from "../lib/types";
import ThreeBackground from "../components/ThreeBackground";
import ThreeHeroOrb from "../components/ThreeHeroOrb";

export default function LandingPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const tableParam = searchParams.get("table") || "1";
  const tableId = parseInt(tableParam, 10) || 1;

  const [showSplash, setShowSplash] = useState(true);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const { isRegistered, setSession } = useSessionStore();

  // If already registered for this table, redirect immediately
  useEffect(() => {
    if (isRegistered) {
      navigate("/customer/menu", { replace: true });
    }
  }, [isRegistered, navigate]);

  // Splash screen timeout
  useEffect(() => {
    const timer = setTimeout(() => setShowSplash(false), 2200);
    return () => clearTimeout(timer);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Please enter your name to continue");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const res = (await customerApi.onboard({
        name: name.trim(),
        phone_number: phone.trim() || undefined,
        table_id: tableId,
      })) as { customer_id?: string; id?: string; name: string; table_id: number };

      setSession({
        customer_id: res.customer_id || res.id || "",
        name: res.name,
        phone_number: phone.trim() || null,
        table_id: res.table_id,
      });

      navigate("/customer/menu", { replace: true });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Registration failed";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh flex items-center justify-center p-4 relative overflow-hidden bg-[var(--color-bg-primary)]">
      {/* Three.js 3D WebGL Ambient Background */}
      <ThreeBackground />

      <AnimatePresence mode="wait">
        {showSplash ? (
          /* ---- Splash Screen with 3D WebGL Hero Orb ---- */
          <motion.div
            key="splash"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.1 }}
            transition={{ duration: 0.6 }}
            className="text-center z-10"
          >
            <div className="mb-4">
              <ThreeHeroOrb size={120} />
            </div>
            <h1 className="text-4xl font-bold gradient-text tracking-tight mb-2">
              Neural Bites
            </h1>
            <p className="text-[var(--color-text-secondary)] text-sm flex items-center justify-center gap-1.5">
              <Sparkles size={14} className="text-amber-400" />
              AI & 3D Powered Dining Experience
            </p>
          </motion.div>
        ) : (
          /* ---- Registration Form ---- */
          <motion.div
            key="form"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="w-full max-w-md z-10"
          >
            <div className="glass rounded-3xl p-8 glow-purple">
              {/* Header */}
              <div className="text-center mb-8">
                <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-purple-500/10 text-purple-400 mb-4 border border-purple-500/20">
                  <Utensils size={28} />
                </div>
                <h2 className="text-2xl font-bold tracking-tight mb-1">
                  Welcome to Neural Bites
                </h2>
                <p className="text-[var(--color-text-secondary)] text-sm">
                  Table #{tableId} — Let&apos;s get you started
                </p>
              </div>

              {/* Form */}
              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-2">
                    Your Name *
                  </label>
                  <div className="relative">
                    <User
                      size={18}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
                    />
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g., Anand"
                      className="w-full pl-10 pr-4 py-3 rounded-xl bg-white/5 border border-[var(--color-border)] text-white placeholder:text-[var(--color-text-muted)] focus:outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500 transition-all"
                      autoFocus
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-[var(--color-text-secondary)] mb-2">
                    Phone Number{" "}
                    <span className="text-[var(--color-text-muted)] font-normal">
                      (optional)
                    </span>
                  </label>
                  <div className="relative">
                    <Phone
                      size={18}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
                    />
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 9876543210"
                      className="w-full pl-10 pr-4 py-3 rounded-xl bg-white/5 border border-[var(--color-border)] text-white placeholder:text-[var(--color-text-muted)] focus:outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500 transition-all"
                    />
                  </div>
                </div>

                {error && (
                  <motion.p
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="text-red-400 text-sm text-center bg-red-500/10 rounded-lg p-2 border border-red-500/20"
                  >
                    {error}
                  </motion.p>
                )}

                <motion.button
                  type="submit"
                  disabled={loading}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className="w-full py-4 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-600 text-white font-semibold text-lg flex items-center justify-center gap-2 disabled:opacity-50 hover:shadow-lg hover:shadow-purple-500/25 transition-shadow cursor-pointer"
                >
                  {loading ? (
                    <Loader2 size={22} className="animate-spin" />
                  ) : (
                    <>
                      Start Dining
                      <ArrowRight size={20} />
                    </>
                  )}
                </motion.button>
              </form>


            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
