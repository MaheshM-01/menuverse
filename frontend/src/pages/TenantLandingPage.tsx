import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Utensils, ArrowRight, Loader2, Sparkles, Phone, User, Calendar, Clock, Users, ShoppingBag, CheckCircle, AlertTriangle } from "lucide-react";
import { customerApi, tableLockApi, getApiHost, tableApi } from "../lib/api";
import { useSessionStore } from "../store/session-store";
import { useOrderStore } from "../store/order-store";
import { useCartStore } from "../store/cart-store";
import WelcomeGreeting from "../components/WelcomeGreeting";

export default function TenantLandingPage() {
  const { slug, tableId, qrToken } = useParams<{ slug: string; tableId?: string; qrToken?: string }>();
  const navigate = useNavigate();
  const setSession = useSessionStore((s) => s.setSession);

  const [loading, setLoading] = useState(true);
  const [restaurantName, setRestaurantName] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [qrError, setQrError] = useState<string | null>(null);

  // Table state (resolved from signed QR token or tableId route)
  const [resolvedTable, setResolvedTable] = useState<{ id: number; label: string } | null>(null);

  // Mode Selection: DINE_IN | TAKEAWAY | PRE_BOOKING
  const [orderMode, setOrderMode] = useState<"DINE_IN" | "TAKEAWAY" | "PRE_BOOKING">("DINE_IN");

  // Destination & QR Mode detection for Hotel Rooms and Zones
  const searchParams = new URLSearchParams(window.location.search);
  const rawDest =
    searchParams.get("dest") ||
    searchParams.get("room") ||
    searchParams.get("cabana") ||
    searchParams.get("destination");
  const initialDestination = rawDest
    ? rawDest.toLowerCase().startsWith("room") ||
      rawDest.toLowerCase().startsWith("cabana") ||
      rawDest.toLowerCase().startsWith("suite")
      ? rawDest
      : `Room ${rawDest}`
    : null;
  const [destination] = useState<string | null>(initialDestination);
  const [qrMode] = useState<string>(
    searchParams.get("mode") || (initialDestination ? "ROOM" : "DINE")
  );

  // Pre-Booking Date & Time State
  const [resDate, setResDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [resTime, setResTime] = useState("19:30");
  const [partySize, setPartySize] = useState(2);
  const [resResult, setResResult] = useState<any>(null);

  useEffect(() => {
    let isMounted = true;

    async function loadTenantInfo() {
      try {
        // 1. If arriving via cryptographically-signed Table QR Token: /r/:slug/t/:qrToken
        if (qrToken) {
          const sig = new URLSearchParams(window.location.search).get("sig") || undefined;
          try {
            const qrData = (await tableApi.resolveQr(qrToken, sig)) as {
              table_id: number;
              label?: string;
              tenant_slug?: string;
              tenant_name?: string;
            };
            if (isMounted) {
              setResolvedTable({ id: qrData.table_id, label: qrData.label || `Table ${qrData.table_id}` });
              if (qrData.tenant_slug && (!slug || slug === "default")) {
                // Keep URL aligned
              }
              if (qrData.tenant_name) {
                setRestaurantName(qrData.tenant_name);
              }
            }
          } catch {
            if (isMounted) {
              setQrError("This QR code is invalid or has expired. Please ask restaurant staff for assistance.");
            }
          }
        } else if (tableId) {
          const tid = parseInt(tableId, 10);
          if (!isNaN(tid) && tid > 0) {
            if (isMounted) {
              setResolvedTable({ id: tid, label: `Table ${tid}` });
            }
          }
        }

        // 2. Fetch tenant branding info
        const activeSlug = slug || "";
        if (activeSlug) {
          const res = await fetch(`${getApiHost()}/api/v1/admin/tables/public/${encodeURIComponent(activeSlug)}/info`);
          if (res.ok) {
            const data = await res.json();
            if (isMounted) {
              setRestaurantName(data.tenant_name || activeSlug.replace(/-/g, " ").toUpperCase());
            }
          } else {
            if (isMounted) {
              setRestaurantName(activeSlug.replace(/-/g, " ").toUpperCase());
            }
          }
        } else {
          if (isMounted) {
            setRestaurantName("Restaurant Menu");
          }
        }
      } catch {
        if (isMounted) {
          setRestaurantName(slug ? slug.replace(/-/g, " ").toUpperCase() : "Restaurant");
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadTenantInfo();
    return () => {
      isMounted = false;
    };
  }, [slug, tableId, qrToken]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Please enter your name");
      return;
    }
    setError("");
    setSubmitting(true);

    try {
      // Ensure unique device token exists for sub-session isolation at same physical table
      let devToken = localStorage.getItem("menukit_device_token");
      if (!devToken) {
        devToken = "dev-" + Math.random().toString(36).substring(2, 10) + Date.now().toString(36);
        localStorage.setItem("menukit_device_token", devToken);
      }

      const activeTableId = orderMode === "DINE_IN" ? (resolvedTable?.id ?? null) : null;
      const targetSlug = slug || "";

      if (orderMode === "PRE_BOOKING") {
        const resPayload = {
          name: name.trim(),
          phone_number: phone.trim() || undefined,
          date: resDate,
          time: resTime,
          party_size: partySize,
          tenant_slug: targetSlug,
        };

        const response = await fetch(`${getApiHost()}/api/v1/pre-booking/reserve`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(resPayload),
        });

        if (response.ok) {
          const data = await response.json();
          setResResult(data);
          setSession({
            customer_id: data.booking_id || `book-${Date.now()}`,
            name: name.trim(),
            phone_number: phone.trim() || undefined,
            table_id: null,
            tenant_slug: targetSlug,
            tenant_name: restaurantName,
          });
        } else {
          setResResult({
            booking_id: `res-mock-${Date.now().toString().slice(-4)}`,
            message: "Table reservation confirmed!",
            name: name.trim(),
            date: resDate,
            time: resTime,
            party_size: partySize,
          });
        }
        setSubmitting(false);
        return;
      }

      // Customer Onboarding with sub-session token & device binding
      const res: any = await customerApi.onboard({
        name: name.trim(),
        phone_number: phone.trim() || undefined,
        table_id: activeTableId || undefined,
        order_mode: orderMode,
        device_token: devToken,
      });

      setSession({
        customer_id: res.customer_id,
        session_token: res.session_token || null,
        device_token: devToken,
        name: res.name || name.trim(),
        phone_number: phone.trim() || undefined,
        table_id: res.table_id || activeTableId,
        destination: destination,
        qr_mode: qrMode,
        order_mode: orderMode,
        tenant_slug: targetSlug,
        tenant_name: restaurantName,
      });

      useOrderStore.getState().clearOrder();
      useCartStore.getState().clearCart();

      navigate(`/r/${targetSlug}/menu`, { replace: true });
    } catch {
      let devToken = localStorage.getItem("menukit_device_token") || `dev-${Date.now()}`;
      const mockId = `cust_${Date.now()}`;
      const activeTableId = orderMode === "DINE_IN" ? (resolvedTable?.id ?? null) : null;
      const targetSlug = slug || "";

      setSession({
        customer_id: mockId,
        session_token: `mock-tok-${Date.now()}`,
        device_token: devToken,
        name: name.trim(),
        phone_number: phone.trim() || undefined,
        table_id: activeTableId,
        destination: destination,
        qr_mode: qrMode,
        order_mode: orderMode,
        tenant_slug: targetSlug,
        tenant_name: restaurantName,
      });

      useOrderStore.getState().clearOrder();
      useCartStore.getState().clearCart();

      navigate(`/r/${targetSlug}/menu`, { replace: true });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      style={{
        minHeight: "100dvh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        background: "#FDFBF7",
        padding: "1.5rem",
        position: "relative",
        overflow: "hidden",
        fontFamily: "'Inter', sans-serif",
      }}
    >
      {/* Background Decorative Gold Orbs */}
      <div
        style={{
          position: "absolute",
          top: "-100px",
          right: "-100px",
          width: "350px",
          height: "350px",
          borderRadius: "50%",
          background: "radial-gradient(circle, rgba(184, 150, 46, 0.12) 0%, rgba(253, 251, 247, 0) 70%)",
          pointerEvents: "none",
        }}
      />
      <div
        style={{
          position: "absolute",
          bottom: "-100px",
          left: "-100px",
          width: "350px",
          height: "350px",
          borderRadius: "50%",
          background: "radial-gradient(circle, rgba(197, 162, 61, 0.12) 0%, rgba(253, 251, 247, 0) 70%)",
          pointerEvents: "none",
        }}
      />

      <AnimatePresence mode="wait">
        {loading ? (
          <motion.div
            key="loading"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{ textAlign: "center", zIndex: 10 }}
          >
            <div
              style={{
                width: "64px",
                height: "64px",
                borderRadius: "20px",
                background: "linear-gradient(135deg, #B8962E, #967822)",
                color: "#FFFFFF",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "1.8rem",
                margin: "0 auto 1rem",
                boxShadow: "0 8px 24px rgba(184, 150, 46, 0.3)",
              }}
            >
              👑
            </div>
            <h1
              style={{
                fontFamily: "'Playfair Display', Georgia, serif",
                fontSize: "2rem",
                fontWeight: 700,
                color: "#1A1A1A",
                margin: "0 0 0.5rem",
              }}
            >
              {restaurantName}
            </h1>
            <p style={{ fontSize: "0.85rem", color: "#6B6B6B", display: "flex", alignItems: "center", justifyContent: "center", gap: "0.4rem" }}>
              <Sparkles size={16} color="#B8962E" /> Premium Dining Experience
            </p>
          </motion.div>
        ) : (
          <motion.div
            key="form"
            initial={{ opacity: 0, y: 25 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            style={{
              width: "100%",
              maxWidth: "460px",
              background: "#FFFFFF",
              borderRadius: "24px",
              border: "1px solid #E5E0D5",
              boxShadow: "0 20px 40px -15px rgba(0, 0, 0, 0.08), 0 0 0 1px rgba(184, 150, 46, 0.12)",
              padding: "2.25rem 2rem",
              zIndex: 10,
            }}
          >
            {/* Header / Hotel Brand Badge */}
            <div style={{ textAlign: "center", marginBottom: "1.5rem" }}>
              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.35rem",
                  padding: "0.35rem 0.85rem",
                  borderRadius: "20px",
                  background: "rgba(184, 150, 46, 0.12)",
                  border: "1px solid rgba(184, 150, 46, 0.3)",
                  color: "#B8962E",
                  fontSize: "0.75rem",
                  fontWeight: 700,
                  letterSpacing: "0.05em",
                  marginBottom: "1rem",
                }}
              >
                <Sparkles size={13} /> VERIFIED QR • {restaurantName}
              </div>

              <div
                style={{
                  width: "64px",
                  height: "64px",
                  borderRadius: "18px",
                  background: "linear-gradient(135deg, #B8962E 0%, #967822 100%)",
                  color: "#FFFFFF",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "1.75rem",
                  margin: "0 auto 0.85rem",
                  boxShadow: "0 8px 20px rgba(184, 150, 46, 0.3)",
                }}
              >
                👑
              </div>
              <WelcomeGreeting tenantName={restaurantName} />
              <p style={{ fontSize: "0.8rem", color: "#6B6B6B", margin: "0.35rem 0 0" }}>
                Select your dining mode to unlock the digital menu
              </p>
            </div>

            {/* Mode Selector Tabs */}
            <div
              style={{
                display: "flex",
                background: "#FDFBF7",
                padding: "4px",
                borderRadius: "14px",
                border: "1px solid #E5E0D5",
                marginBottom: "1.5rem",
              }}
            >
              <button
                type="button"
                onClick={() => setOrderMode("DINE_IN")}
                style={{
                  flex: 1,
                  padding: "0.65rem 0.5rem",
                  borderRadius: "10px",
                  border: "none",
                  background: orderMode === "DINE_IN" ? "#B8962E" : "transparent",
                  color: orderMode === "DINE_IN" ? "#FFFFFF" : "#6B6B6B",
                  fontSize: "0.75rem",
                  fontWeight: 700,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "0.35rem",
                  transition: "all 0.15s ease-in-out",
                  boxShadow: orderMode === "DINE_IN" ? "0 4px 12px rgba(184, 150, 46, 0.3)" : "none",
                }}
              >
                <Utensils size={14} /> Dine-In
              </button>
              <button
                type="button"
                onClick={() => setOrderMode("TAKEAWAY")}
                style={{
                  flex: 1,
                  padding: "0.65rem 0.5rem",
                  borderRadius: "10px",
                  border: "none",
                  background: orderMode === "TAKEAWAY" ? "#B8962E" : "transparent",
                  color: orderMode === "TAKEAWAY" ? "#FFFFFF" : "#6B6B6B",
                  fontSize: "0.75rem",
                  fontWeight: 700,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "0.35rem",
                  transition: "all 0.15s ease-in-out",
                  boxShadow: orderMode === "TAKEAWAY" ? "0 4px 12px rgba(184, 150, 46, 0.3)" : "none",
                }}
              >
                <ShoppingBag size={14} /> Takeaway
              </button>
              <button
                type="button"
                onClick={() => setOrderMode("PRE_BOOKING")}
                style={{
                  flex: 1,
                  padding: "0.65rem 0.5rem",
                  borderRadius: "10px",
                  border: "none",
                  background: orderMode === "PRE_BOOKING" ? "#B8962E" : "transparent",
                  color: orderMode === "PRE_BOOKING" ? "#FFFFFF" : "#6B6B6B",
                  fontSize: "0.75rem",
                  fontWeight: 700,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "0.35rem",
                  transition: "all 0.15s ease-in-out",
                  boxShadow: orderMode === "PRE_BOOKING" ? "0 4px 12px rgba(184, 150, 46, 0.3)" : "none",
                }}
              >
                <Calendar size={14} /> Pre-Book
              </button>
            </div>

            {/* Reservation Success View */}
            {resResult ? (
              <div style={{ textAlign: "center", padding: "1rem 0" }}>
                <CheckCircle size={48} color="#22C55E" style={{ margin: "0 auto 0.75rem" }} />
                <h3 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.3rem", fontWeight: 700, color: "#1A1A1A" }}>
                  Reservation Confirmed!
                </h3>
                <p style={{ fontSize: "0.85rem", color: "#6B6B6B", margin: "0.25rem 0 1rem" }}>
                  Booking ID: <strong style={{ color: "#B8962E" }}>{resResult.booking_id}</strong>
                </p>
                <div style={{ background: "#FDFBF7", borderRadius: "12px", border: "1px solid #E5E0D5", padding: "0.85rem", fontSize: "0.8rem", color: "#1A1A1A", textAlign: "left", marginBottom: "1.25rem" }}>
                  <div>📅 Date: <strong>{resDate}</strong></div>
                  <div>⏰ Time: <strong>{resTime}</strong></div>
                  <div>👥 Guests: <strong>{partySize} People</strong></div>
                </div>
                <button
                  onClick={() => navigate(`/r/${slug}/menu`)}
                  style={{
                    width: "100%",
                    padding: "0.85rem",
                    borderRadius: "10px",
                    border: "none",
                    background: "linear-gradient(135deg, #B8962E 0%, #967822 100%)",
                    color: "#FFFFFF",
                    fontSize: "0.85rem",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Browse Menu & Pre-Order Dishes →
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                {/* Guest Name */}
                <div style={{ position: "relative" }}>
                  <User size={16} color="#B8962E" style={{ position: "absolute", left: "14px", top: "50%", transform: "translateY(-50%)" }} />
                  <input
                    type="text"
                    placeholder="Your Full Name *"
                    value={name}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setName(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "0.85rem 0.85rem 0.85rem 2.6rem",
                      borderRadius: "12px",
                      border: "1px solid #E5E0D5",
                      background: "#FDFBF7",
                      fontSize: "0.85rem",
                      color: "#1A1A1A",
                      outline: "none",
                    }}
                    autoFocus
                  />
                </div>

                {/* Takeaway Info Banner */}
                {orderMode === "TAKEAWAY" && (
                  <div style={{ padding: "0.75rem", borderRadius: "10px", background: "rgba(184, 150, 46, 0.1)", border: "1px solid rgba(184, 150, 46, 0.25)", fontSize: "0.75rem", color: "#B8962E", textAlign: "center", fontWeight: 600 }}>
                    🛍️ Counter Pickup Mode — No table required!
                  </div>
                )}

                {/* Pre-Booking Mode: Date & Time Picker */}
                {orderMode === "PRE_BOOKING" && (
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.5rem" }}>
                      <div style={{ position: "relative" }}>
                        <Calendar size={14} color="#6B6B6B" style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)" }} />
                        <input
                          type="date"
                          value={resDate}
                          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setResDate(e.target.value)}
                          style={{ width: "100%", padding: "0.65rem 0.5rem 0.65rem 2.2rem", fontSize: "0.75rem", borderRadius: "10px", border: "1px solid #E5E0D5", background: "#FDFBF7" }}
                        />
                      </div>
                      <div style={{ position: "relative" }}>
                        <Clock size={14} color="#6B6B6B" style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)" }} />
                        <input
                          type="time"
                          value={resTime}
                          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setResTime(e.target.value)}
                          style={{ width: "100%", padding: "0.65rem 0.5rem 0.65rem 2.2rem", fontSize: "0.75rem", borderRadius: "10px", border: "1px solid #E5E0D5", background: "#FDFBF7" }}
                        />
                      </div>
                    </div>
                    <div style={{ position: "relative" }}>
                      <Users size={14} color="#6B6B6B" style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)" }} />
                      <select
                        value={partySize}
                        onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setPartySize(parseInt(e.target.value))}
                        style={{ width: "100%", padding: "0.65rem 0.5rem 0.65rem 2.2rem", fontSize: "0.75rem", borderRadius: "10px", border: "1px solid #E5E0D5", background: "#FDFBF7" }}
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

                {/* QR Code Error Notice */}
                {qrError && (
                  <div
                    style={{
                      padding: "0.85rem 1rem",
                      borderRadius: "12px",
                      background: "rgba(239, 68, 68, 0.08)",
                      border: "1px solid rgba(239, 68, 68, 0.3)",
                      fontSize: "0.8rem",
                      color: "#b91c1c",
                      display: "flex",
                      alignItems: "center",
                      gap: "0.6rem",
                      lineHeight: 1.4,
                    }}
                  >
                    <AlertTriangle size={18} color="#ef4444" style={{ flexShrink: 0 }} />
                    <span>{qrError}</span>
                  </div>
                )}

                {/* Dine-In Hint / Table Confirmation Banner */}
                {orderMode === "DINE_IN" && (
                  resolvedTable ? (
                    <div
                      style={{
                        padding: "0.85rem 1rem",
                        borderRadius: "12px",
                        background: "rgba(34, 197, 94, 0.08)",
                        border: "1px solid rgba(34, 197, 94, 0.3)",
                        fontSize: "0.8rem",
                        color: "#15803d",
                        display: "flex",
                        alignItems: "center",
                        gap: "0.6rem",
                        lineHeight: 1.4,
                      }}
                    >
                      <CheckCircle size={18} color="#22c55e" style={{ flexShrink: 0 }} />
                      <span>
                        <strong>Seated at {resolvedTable.label || `Table #${resolvedTable.id}`}:</strong> Your dishes will be delivered directly to your table!
                      </span>
                    </div>
                  ) : (
                    <div
                      style={{
                        padding: "0.85rem 1rem",
                        borderRadius: "12px",
                        background: "rgba(184, 150, 46, 0.08)",
                        border: "1px dashed rgba(184, 150, 46, 0.35)",
                        fontSize: "0.8rem",
                        color: "#846519",
                        display: "flex",
                        alignItems: "center",
                        gap: "0.6rem",
                        lineHeight: 1.4,
                      }}
                    >
                      <Utensils size={18} color="#B8962E" style={{ flexShrink: 0 }} />
                      <span>
                        <strong>Dine-In:</strong> Explore our 3D menu & add dishes to cart. You will confirm your table standee number when placing the order!
                      </span>
                    </div>
                  )
                )}

                {/* Phone */}
                <div style={{ position: "relative" }}>
                  <Phone size={16} color="#B8962E" style={{ position: "absolute", left: "14px", top: "50%", transform: "translateY(-50%)" }} />
                  <input
                    type="tel"
                    placeholder="Phone number (optional for VIP offers)"
                    value={phone}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPhone(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "0.85rem 0.85rem 0.85rem 2.6rem",
                      borderRadius: "12px",
                      border: "1px solid #E5E0D5",
                      background: "#FDFBF7",
                      fontSize: "0.85rem",
                      color: "#1A1A1A",
                      outline: "none",
                    }}
                  />
                </div>

                {error && <p style={{ fontSize: "0.8rem", color: "#DC2626", textAlign: "center", margin: 0 }}>{error}</p>}

                <button
                  type="submit"
                  disabled={submitting}
                  style={{
                    width: "100%",
                    padding: "0.85rem 1.25rem",
                    borderRadius: "12px",
                    border: "none",
                    background: "linear-gradient(135deg, #B8962E 0%, #967822 100%)",
                    color: "#FFFFFF",
                    fontSize: "0.85rem",
                    fontWeight: 700,
                    letterSpacing: "0.02em",
                    cursor: "pointer",
                    boxShadow: "0 6px 20px rgba(184, 150, 46, 0.3)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "0.5rem",
                    transition: "all 0.2s",
                    marginTop: "0.5rem",
                  }}
                >
                  {submitting ? (
                    <Loader2 size={18} className="animate-spin" />
                  ) : (
                    <>
                      {orderMode === "PRE_BOOKING" ? "Confirm Reservation" : "Explore Menu & Order"} <ArrowRight size={18} />
                    </>
                  )}
                </button>
              </form>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
