/**
 * Tenant Landing Page — Multi-Mode Customer Onboarding & Pre-Booking.
 * Supports 3 Dining Modes:
 * 1. 🍽️ Dine-In (Table ordering)
 * 2. 🛍️ Takeaway / Parcel (No table required, counter pickup)
 * 3. 📅 Pre-Book Table (Advance reservation)
 */

import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Utensils, ArrowRight, Loader2, Sparkles, Phone, User, Calendar, Clock, Users, ShoppingBag, CheckCircle } from "lucide-react";
import { customerApi, getApiHost } from "../lib/api";
import { useSessionStore } from "../store/session-store";
import { useOrderStore } from "../store/order-store";
import { useCartStore } from "../store/cart-store";

export default function TenantLandingPage() {
  const { slug, tableId } = useParams<{ slug: string; tableId: string }>();
  const navigate = useNavigate();
  const defaultTable = parseInt(tableId || "1", 10);

  // Modes: DINE_IN, TAKEAWAY, PRE_BOOKING
  const [orderMode, setOrderMode] = useState<"DINE_IN" | "TAKEAWAY" | "PRE_BOOKING">("DINE_IN");
  const [selectedTable, setSelectedTable] = useState<number>(defaultTable);

  // Pre-booking fields
  const [resDate, setResDate] = useState(new Date().toISOString().split("T")[0]);
  const [resTime, setResTime] = useState("20:00");
  const [partySize, setPartySize] = useState(2);
  const [resResult, setResResult] = useState<any>(null);

  const [tenantInfo, setTenantInfo] = useState<{
    tenant_id: string;
    name: string;
    slug: string;
    logo_url: string | null;
  } | null>(null);

  const [showSplash, setShowSplash] = useState(true);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [resolving, setResolving] = useState(true);
  const [error, setError] = useState("");

  const { isRegistered, tenant_slug, setSession } = useSessionStore();

  // If session is active for this tenant, allow seamless session continuation to menu
  useEffect(() => {
    if (isRegistered && tenant_slug === slug) {
      navigate(`/r/${slug}/menu`, { replace: true });
    }
  }, [isRegistered, tenant_slug, slug, navigate]);

  // Resolve tenant from slug
  useEffect(() => {
    if (!slug) return;
    fetch(`${getApiHost()}/api/v1/tenants/resolve/${slug}`)
      .then((r) => {
        if (!r.ok) throw new Error("Restaurant not found");
        return r.json();
      })
      .then((data) => {
        setTenantInfo(data);
        setResolving(false);
      })
      .catch(() => {
        setError("This restaurant was not found. Please check the QR code.");
        setResolving(false);
      });
  }, [slug]);

  // Splash timeout
  useEffect(() => {
    const timer = setTimeout(() => setShowSplash(false), 2000);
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
      if (orderMode === "PRE_BOOKING") {
        // Pre-booking API call
        const res = await fetch(`${getApiHost()}/api/v1/reservations`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tenant_slug: slug,
            customer_name: name.trim(),
            customer_phone: phone.trim() || "N/A",
            reservation_datetime: `${resDate}T${resTime}:00Z`,
            party_size: partySize,
            table_id: selectedTable,
          }),
        }).then((r) => r.json());

        setResResult(res.reservation);
        setLoading(false);
        return;
      }

      // Customer Registration (Dine-In or Takeaway)
      const res = (await customerApi.onboard({
        name: name.trim(),
        phone_number: phone.trim() || undefined,
        table_id: orderMode === "DINE_IN" ? selectedTable : undefined,
        order_mode: orderMode,
      } as any)) as { customer_id?: string; id?: string; name: string; table_id: number };

      // Clear any prior customer session, orders, and cart before starting fresh session!
      useOrderStore.getState().clearOrder();
      useCartStore.getState().clearCart();

      setSession({
        customer_id: res.customer_id || res.id || "",
        name: res.name,
        phone_number: phone.trim() || null,
        table_id: res.table_id || 0,
        tenant_slug: slug,
        tenant_name: tenantInfo?.name,
      });
      useSessionStore.getState().setActiveOrderId(null);

      navigate(`/r/${slug}/menu`, { replace: true });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Registration failed";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  if (resolving) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[var(--color-bg-primary)]">
        <Loader2 className="animate-spin text-purple-400" size={40} />
      </div>
    );
  }

  const restaurantName = tenantInfo?.name || "Restaurant";

  return (
    <div className="min-h-dvh flex items-center justify-center p-4 relative overflow-hidden bg-[var(--color-bg-primary)]">
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: "radial-gradient(circle at 30% 20%, rgba(99,102,241,0.15), transparent 50%), radial-gradient(circle at 70% 80%, rgba(236,72,153,0.1), transparent 50%)",
          zIndex: 0,
        }}
      />

      <AnimatePresence mode="wait">
        {showSplash ? (
          <motion.div
            key="splash"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.1 }}
            transition={{ duration: 0.5 }}
            className="text-center z-10"
          >
            <div
              style={{
                width: 100, height: 100, borderRadius: "24px",
                background: "linear-gradient(135deg, #6366f1, #ec4899)",
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: "2.5rem", margin: "0 auto 1rem",
              }}
            >
              🍽️
            </div>
            <h1 className="text-4xl font-bold gradient-text tracking-tight mb-2">
              {restaurantName}
            </h1>
            <p className="text-[var(--color-text-secondary)] text-sm flex items-center justify-center gap-1.5">
              <Sparkles size={14} className="text-amber-400" />
              AI & 3D Powered Dining Experience
            </p>
          </motion.div>
        ) : (
          <motion.div
            key="form"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="w-full max-w-md z-10"
          >
            <div className="glass rounded-3xl p-8 glow-purple">
              {/* Header / Hotel Brand Pop-Up Banner */}
              <div className="text-center mb-6">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-500/10 border border-purple-500/20 text-purple-300 text-xs font-semibold mb-3">
                  <Sparkles size={12} className="text-amber-400" />
                  Verified QR • {restaurantName}
                </div>
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-indigo-500 to-pink-500 p-0.5 mx-auto mb-3 shadow-lg shadow-purple-500/30">
                  <div className="w-full h-full bg-[var(--color-bg-primary)] rounded-[14px] flex items-center justify-center text-2xl">
                    🍽️
                  </div>
                </div>
                <h2 className="text-2xl font-extrabold tracking-tight mb-1 text-white">
                  Welcome to {restaurantName}
                </h2>
                <p className="text-[var(--color-text-muted)] text-xs">
                  Instant QR Ordering • Select mode to begin
                </p>
              </div>

              {/* Mode Selector Tabs */}
              <div className="flex bg-white/5 p-1 rounded-2xl mb-6 border border-white/10">
                <button
                  type="button"
                  onClick={() => setOrderMode("DINE_IN")}
                  className={`flex-1 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    orderMode === "DINE_IN"
                      ? "bg-purple-600 text-white shadow-lg"
                      : "text-[var(--color-text-muted)] hover:text-white"
                  }`}
                >
                  <Utensils size={14} />
                  Dine-In
                </button>
                <button
                  type="button"
                  onClick={() => setOrderMode("TAKEAWAY")}
                  className={`flex-1 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    orderMode === "TAKEAWAY"
                      ? "bg-purple-600 text-white shadow-lg"
                      : "text-[var(--color-text-muted)] hover:text-white"
                  }`}
                >
                  <ShoppingBag size={14} />
                  Takeaway
                </button>
                <button
                  type="button"
                  onClick={() => setOrderMode("PRE_BOOKING")}
                  className={`flex-1 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    orderMode === "PRE_BOOKING"
                      ? "bg-purple-600 text-white shadow-lg"
                      : "text-[var(--color-text-muted)] hover:text-white"
                  }`}
                >
                  <Calendar size={14} />
                  Pre-Book
                </button>
              </div>

              {/* Reservation Success View */}
              {resResult ? (
                <div className="text-center py-4 space-y-4">
                  <div className="w-16 h-16 bg-emerald-500/20 text-emerald-400 rounded-full flex items-center justify-center mx-auto">
                    <CheckCircle size={36} />
                  </div>
                  <h3 className="text-xl font-bold text-emerald-400">Table Pre-Booked!</h3>
                  <p className="text-sm text-gray-300">
                    Reservation Code: <strong className="text-purple-400 font-mono text-base">{resResult.reservation_code}</strong>
                  </p>
                  <div className="bg-white/5 p-4 rounded-xl text-xs text-left space-y-1.5 text-gray-300 border border-white/10">
                    <div>👤 Name: <strong>{resResult.customer_name}</strong></div>
                    <div>👥 Guests: <strong>{resResult.party_size} People</strong></div>
                    <div>📅 Time: <strong>{new Date(resResult.reservation_date).toLocaleString()}</strong></div>
                  </div>
                  <button
                    onClick={() => {
                      setSession({
                        customer_id: resResult.reservation_id,
                        name: resResult.customer_name,
                        phone_number: resResult.customer_phone,
                        table_id: 0,
                        tenant_slug: slug,
                        tenant_name: tenantInfo?.name,
                      });
                      navigate(`/r/${slug}/menu`);
                    }}
                    className="w-full py-3.5 rounded-xl font-semibold text-sm bg-purple-600 hover:bg-purple-500 text-white transition-all cursor-pointer"
                  >
                    Browse & Pre-Order Menu →
                  </button>
                </div>
              ) : (
                /* Form */
                <form onSubmit={handleSubmit} className="space-y-4">
                  {/* Name */}
                  <div className="relative">
                    <User
                      size={16}
                      className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
                    />
                    <input
                      type="text"
                      placeholder="Your name *"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full pl-11 pr-4 py-3.5 rounded-xl bg-white/5 border border-[var(--color-border)] text-white placeholder:text-[var(--color-text-muted)] focus:outline-none focus:border-purple-500/50 transition-all"
                      autoFocus
                    />
                  </div>


                  {/* Takeaway Info Banner */}
                  {orderMode === "TAKEAWAY" && (
                    <div className="p-3 rounded-xl bg-purple-500/10 border border-purple-500/20 text-xs text-purple-300 text-center">
                      🛍️ Counter Pickup Mode — No table required!
                    </div>
                  )}

                  {/* Pre-Booking Mode: Date & Time Picker */}
                  {orderMode === "PRE_BOOKING" && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-2">
                        <div className="relative">
                          <Calendar size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                          <input
                            type="date"
                            value={resDate}
                            onChange={(e) => setResDate(e.target.value)}
                            className="w-full pl-9 pr-2 py-2.5 text-xs rounded-xl bg-white/5 border border-white/10 text-white outline-none"
                          />
                        </div>
                        <div className="relative">
                          <Clock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                          <input
                            type="time"
                            value={resTime}
                            onChange={(e) => setResTime(e.target.value)}
                            className="w-full pl-9 pr-2 py-2.5 text-xs rounded-xl bg-white/5 border border-white/10 text-white outline-none"
                          />
                        </div>
                      </div>
                      <div className="relative">
                        <Users size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                        <select
                          value={partySize}
                          onChange={(e) => setPartySize(parseInt(e.target.value))}
                          className="w-full pl-9 pr-3 py-2.5 text-xs rounded-xl bg-[var(--color-bg-primary)] border border-white/10 text-white outline-none"
                        >
                          {[1, 2, 3, 4, 5, 6, 8, 10, 15, 20].map((n) => (
                            <option key={n} value={n}>
                              {n} Guests / People
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}

                  {/* Phone */}
                  <div className="relative">
                    <Phone
                      size={16}
                      className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
                    />
                    <input
                      type="tel"
                      placeholder="Phone number (optional for VIP offers)"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full pl-11 pr-4 py-3.5 rounded-xl bg-white/5 border border-[var(--color-border)] text-white placeholder:text-[var(--color-text-muted)] focus:outline-none focus:border-purple-500/50 transition-all"
                    />
                  </div>

                  {error && <p className="text-red-400 text-sm text-center">{error}</p>}

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3.5 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-50"
                    style={{
                      background: "linear-gradient(135deg, #6366f1, #8b5cf6)",
                      border: "none",
                      color: "white",
                    }}
                  >
                    {loading ? (
                      <Loader2 size={18} className="animate-spin" />
                    ) : orderMode === "PRE_BOOKING" ? (
                      <>
                        Confirm Pre-Booking
                        <ArrowRight size={16} />
                      </>
                    ) : (
                      <>
                        Start Ordering
                        <ArrowRight size={16} />
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
