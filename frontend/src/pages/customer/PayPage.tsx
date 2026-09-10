import { useState, useCallback, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  CreditCard,
  Banknote,
  CheckCircle2,
  Loader2,
  ArrowRight,
  Receipt,
  ShieldCheck,
  QrCode,
  Smartphone,
  Hotel,
} from "lucide-react";
import { useSessionStore } from "../../store/session-store";
import { useOrderStore } from "../../store/order-store";
import { useWebSocket } from "../../lib/websocket";
import { paymentApi, customerApi } from "../../lib/api";
import type { WSEvent } from "../../lib/types";

type PaymentState = "select" | "processing" | "waiting_cash" | "success";

export default function PayPage() {
  const navigate = useNavigate();
  const { customer_id, session_token, table_id, destination, qr_mode, active_order_id, tenant_slug } = useSessionStore();
  const { total_amount, markPaid } = useOrderStore();

  const [payState, setPayState] = useState<PaymentState>("select");
  const [error, setError] = useState("");
  const [folioMessage, setFolioMessage] = useState("");
  const [billData, setBillData] = useState<{ subtotal: number; tax: number; total: number } | null>(null);

  // Fetch session-isolated bill from backend
  useEffect(() => {
    if (session_token) {
      customerApi
        .getBill(session_token)
        .then((data: any) => {
          if (data && typeof data.total === "number") {
            setBillData({
              subtotal: data.subtotal,
              tax: data.tax,
              total: data.total,
            });
          }
        })
        .catch(() => {});
    }
  }, [session_token]);

  // Load Razorpay Checkout SDK dynamically
  useEffect(() => {
    if (typeof document !== "undefined" && !document.getElementById("razorpay-sdk")) {
      const script = document.createElement("script");
      script.id = "razorpay-sdk";
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.async = true;
      document.body.appendChild(script);
    }
  }, []);

  const handleWSMessage = useCallback(
    (event: WSEvent) => {
      if (event.event === "payment_verified" && event.status === "PAID") {
        setPayState("success");
        markPaid();
        setTimeout(() => navigate(tenant_slug ? `/r/${tenant_slug}/review` : "/discover"), 2000);
      }
    },
    [markPaid, navigate, tenant_slug]
  );

  useWebSocket({
    channel: `table/${table_id}`,
    onMessage: handleWSMessage,
    enabled: !!table_id,
  });

  const handleOnlinePayment = async (method: "UPI" | "CARD" = "UPI") => {
    if (!active_order_id) return;
    setPayState("processing");
    setError("");

    try {
      // 1. Create Payment Intent from Backend Gateway
      const intent = await paymentApi.createIntent({
        order_id: active_order_id,
        customer_id: customer_id || undefined,
        payment_method: method,
      });

      // 2. Launch Native Razorpay Modal if available
      const rzpKey = intent.key_id;
      if (typeof window !== "undefined" && rzpKey && (window as any).Razorpay) {
        const options = {
          key: rzpKey,
          amount: Math.round(intent.amount * 100),
          currency: intent.currency || "INR",
          name: "L'Architecture Luxury Dining",
          description: `Table ${table_id || "Direct"} - Order #${active_order_id.slice(0, 8)}`,
          order_id: intent.gateway_order_id,
          theme: { color: "#B8962E" },
          handler: async function (response: any) {
            try {
              // 3. Verify Payment Signature
              await paymentApi.verifyOnline({
                payment_id: intent.payment_id,
                gateway_payment_id: response.razorpay_payment_id,
                gateway_signature: response.razorpay_signature,
                gateway_order_id: response.razorpay_order_id || intent.gateway_order_id,
              });
              setPayState("success");
              markPaid();
              setTimeout(() => navigate(tenant_slug ? `/r/${tenant_slug}/review` : "/discover"), 2000);
            } catch (vErr: unknown) {
              const msg = vErr instanceof Error ? vErr.message : "Payment verification failed";
              setError(msg);
              setPayState("select");
            }
          },
          modal: {
            ondismiss: function () {
              setPayState("select");
            },
          },
        };
        const rzp = new (window as any).Razorpay(options);
        rzp.open();
        return;
      }

      // 3. Fallback / Test Auto-Verification (e.g. dev environment without mock browser popup)
      await paymentApi.verifyOnline({
        payment_id: intent.payment_id,
        gateway_payment_id: `pay_test_${Date.now()}`,
        gateway_signature: "mock_signature_valid",
      });
      setPayState("success");
      markPaid();
      setTimeout(() => navigate(tenant_slug ? `/r/${tenant_slug}/review` : "/discover"), 2000);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Payment failed";
      setError(message);
      setPayState("select");
    }
  };

  const handleCashPayment = async () => {
    if (!active_order_id || !customer_id) return;
    setPayState("processing");
    setError("");

    try {
      await paymentApi.requestCash({
        order_id: active_order_id,
        customer_id,
      });
      setPayState("waiting_cash");
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Cash request failed";
      setError(message);
      setPayState("select");
    }
  };

  const handleRoomFolioPayment = async () => {
    if (!active_order_id) return;
    setPayState("processing");
    setError("");

    try {
      const res = await paymentApi.chargeRoomFolio({
        order_id: active_order_id,
        customer_id: customer_id || undefined,
        room_number: destination || (table_id ? `Room ${table_id}` : undefined),
      });
      setFolioMessage(res.message || `Charged to ${destination || "Room"} Folio successfully!`);
      setPayState("success");
      markPaid();
      setTimeout(() => navigate(tenant_slug ? `/r/${tenant_slug}/review` : "/discover"), 2500);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Room Folio charge failed";
      setError(message);
      setPayState("select");
    }
  };

  const subtotal = billData ? billData.subtotal : total_amount;
  const tax = billData ? billData.tax : subtotal * 0.05;
  const grandTotal = billData ? billData.total : subtotal + tax;

  if (payState === "success") {
    return (
      <div style={{ padding: "3rem 1.5rem", textAlign: "center", fontFamily: "'Inter', sans-serif" }}>
        <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 200 }}>
          <div style={{ width: "80px", height: "80px", borderRadius: "50%", background: "rgba(34, 197, 94, 0.12)", color: "#22C55E", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 1.25rem" }}>
            <CheckCircle2 size={48} />
          </div>
          <h2 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.6rem", fontWeight: 700, color: "#1A1A1A", margin: "0 0 0.5rem" }}>
            {folioMessage ? "Charged to Room Folio!" : "Payment Successful!"}
          </h2>
          <p style={{ fontSize: "0.85rem", color: "#6B6B6B" }}>
            {folioMessage || "Redirecting to guest feedback review..."}
          </p>
        </motion.div>
      </div>
    );
  }

  if (payState === "waiting_cash") {
    return (
      <div style={{ padding: "3rem 1.5rem", textAlign: "center", fontFamily: "'Inter', sans-serif" }}>
        <div style={{ background: "#FFFFFF", borderRadius: "20px", border: "1px solid #E5E0D5", padding: "2rem", maxWidth: "420px", margin: "0 auto", boxShadow: "0 10px 30px rgba(0,0,0,0.04)" }}>
          <div style={{ width: "64px", height: "64px", borderRadius: "50%", background: "rgba(184, 150, 46, 0.15)", color: "#B8962E", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 1.25rem" }}>
            <Banknote size={32} />
          </div>
          <h2 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.3rem", fontWeight: 700, color: "#1A1A1A", margin: "0 0 0.5rem" }}>
            Waiting for Cash Verification
          </h2>
          <p style={{ fontSize: "0.85rem", color: "#6B6B6B", marginBottom: "1.25rem", lineHeight: 1.5 }}>
            Staff notified. Please hand over <strong style={{ color: "#B8962E" }}>₹{grandTotal.toFixed(0)}</strong> to your server.
          </p>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "0.5rem", color: "#B8962E", fontWeight: 600, fontSize: "0.85rem" }}>
            <Loader2 size={18} className="animate-spin" /> Awaiting staff confirmation...
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ padding: "1.25rem", paddingBottom: "6rem", display: "flex", flexDirection: "column", gap: "1.25rem", fontFamily: "'Inter', sans-serif" }}>
      {/* Bill Roulette Companion Callout */}
      <motion.div
        initial={{ opacity: 0, y: 5 }}
        animate={{ opacity: 1, y: 0 }}
        style={{
          background: "linear-gradient(135deg, #1C1A17 0%, #2A241C 100%)",
          borderRadius: "16px",
          border: "1.5px solid #C5A572",
          padding: "0.9rem 1rem",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "0.75rem",
          boxShadow: "0 6px 20px rgba(0,0,0,0.12)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "0.65rem" }}>
          <div
            style={{
              width: "36px",
              height: "36px",
              borderRadius: "10px",
              background: "linear-gradient(135deg, #B8962E 0%, #967822 100%)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "1.2rem",
              flexShrink: 0,
            }}
          >
            🎲
          </div>
          <div>
            <div style={{ fontSize: "0.82rem", fontWeight: 800, color: "#FAF7EE" }}>
              Splitting with companions?
            </div>
            <div style={{ fontSize: "0.7rem", color: "#C5BCAE", marginTop: "2px" }}>
              Play <strong>Bill Roulette</strong> to decide who treats! 👑
            </div>
          </div>
        </div>

        <button
          onClick={() => {
            const slug = tenant_slug || window.location.pathname.split("/")[2] || "";
            navigate(`/r/${slug}/entertainment?game=roulette`);
          }}
          style={{
            background: "linear-gradient(135deg, #B8962E 0%, #967822 100%)",
            border: "none",
            borderRadius: "10px",
            padding: "0.5rem 0.85rem",
            color: "#FFFFFF",
            fontSize: "0.72rem",
            fontWeight: 800,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: "0.3rem",
            whiteSpace: "nowrap",
            boxShadow: "0 4px 12px rgba(184, 150, 46, 0.3)",
          }}
        >
          <span>Play</span> <ArrowRight size={13} />
        </button>
      </motion.div>

      {/* Bill Summary */}
      <div style={{ background: "#FFFFFF", borderRadius: "18px", border: "1px solid #E5E0D5", padding: "1.25rem", boxShadow: "0 4px 16px rgba(0,0,0,0.03)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", marginBottom: "1rem" }}>
          <Receipt size={20} color="#B8962E" />
          <h2 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.2rem", fontWeight: 700, color: "#1A1A1A", margin: 0 }}>
            Bill Summary
          </h2>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.85rem", color: "#6B6B6B" }}>
            <span>Subtotal</span>
            <span>₹{total_amount.toFixed(0)}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.85rem", color: "#6B6B6B" }}>
            <span>GST & Tax (5%)</span>
            <span>₹{tax.toFixed(0)}</span>
          </div>
          <div style={{ borderTop: "1px solid #EDE8DD", paddingTop: "0.75rem", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: "0.95rem", fontWeight: 700, color: "#1A1A1A" }}>Grand Total</span>
            <span style={{ fontSize: "1.4rem", fontWeight: 800, color: "#B8962E" }}>
              ₹{grandTotal.toFixed(0)}
            </span>
          </div>
        </div>
      </div>

      {/* Dynamic Payment Methods */}
      <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
        <h3 style={{ fontSize: "0.75rem", fontWeight: 700, color: "#6B6B6B", textTransform: "uppercase", letterSpacing: "0.08em", margin: 0 }}>
          Select Payment Method
        </h3>

        {/* Charge to Room Bill / Hotel Folio */}
        {(destination || qr_mode === "ROOM") && (
          <motion.button
            onClick={handleRoomFolioPayment}
            disabled={payState === "processing" || !active_order_id}
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.98 }}
            style={{
              padding: "1.25rem",
              borderRadius: "16px",
              background: "linear-gradient(135deg, #FBF8F1 0%, #F5EEDC 100%)",
              border: "1.5px solid #B8962E",
              boxShadow: "0 4px 16px rgba(184, 150, 46, 0.15)",
              display: "flex",
              alignItems: "center",
              gap: "1rem",
              cursor: "pointer",
              textAlign: "left",
            }}
          >
            <div style={{ width: "48px", height: "48px", borderRadius: "12px", background: "#B8962E", color: "#FFFFFF", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 3px 10px rgba(184, 150, 46, 0.3)" }}>
              <Hotel size={24} />
            </div>
            <div style={{ flex: 1 }}>
              <p style={{ fontSize: "0.95rem", fontWeight: 800, color: "#1A1A1A", margin: "0 0 2px" }}>
                Charge to Room Bill / Hotel Folio
              </p>
              <p style={{ fontSize: "0.75rem", color: "#6B6B6B", margin: 0 }}>
                Settle at front desk upon checkout • {destination || `Room ${table_id || "304"}`}
              </p>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "0.25rem", fontSize: "0.7rem", color: "#B8962E", fontWeight: 800, background: "rgba(184, 150, 46, 0.12)", padding: "0.3rem 0.6rem", borderRadius: "12px" }}>
              Room Folio
            </div>
          </motion.button>
        )}

        {/* UPI / Instant QR Code */}
        <motion.button
          onClick={() => handleOnlinePayment("UPI")}
          disabled={payState === "processing" || !active_order_id}
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.98 }}
          style={{
            padding: "1.25rem",
            borderRadius: "16px",
            background: "#FFFFFF",
            border: "1px solid #B8962E",
            boxShadow: "0 4px 16px rgba(184, 150, 46, 0.12)",
            display: "flex",
            alignItems: "center",
            gap: "1rem",
            cursor: "pointer",
            textAlign: "left",
          }}
        >
          <div style={{ width: "48px", height: "48px", borderRadius: "12px", background: "rgba(184, 150, 46, 0.15)", color: "#B8962E", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Smartphone size={24} />
          </div>
          <div style={{ flex: 1 }}>
            <p style={{ fontSize: "0.95rem", fontWeight: 700, color: "#1A1A1A", margin: "0 0 2px" }}>
              Instant UPI (GPay, PhonePe, Paytm)
            </p>
            <p style={{ fontSize: "0.75rem", color: "#6B6B6B", margin: 0 }}>
              Zero convenience fee • Fast 1-click verification
            </p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "0.25rem", fontSize: "0.7rem", color: "#22C55E", fontWeight: 700, background: "rgba(34, 197, 94, 0.1)", padding: "0.25rem 0.5rem", borderRadius: "12px" }}>
            <ShieldCheck size={12} /> Fast
          </div>
        </motion.button>

        {/* Credit / Debit Cards / NetBanking */}
        <motion.button
          onClick={() => handleOnlinePayment("CARD")}
          disabled={payState === "processing" || !active_order_id}
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.98 }}
          style={{
            padding: "1.25rem",
            borderRadius: "16px",
            background: "#FFFFFF",
            border: "1px solid #E5E0D5",
            boxShadow: "0 2px 8px rgba(0,0,0,0.03)",
            display: "flex",
            alignItems: "center",
            gap: "1rem",
            cursor: "pointer",
            textAlign: "left",
          }}
        >
          <div style={{ width: "48px", height: "48px", borderRadius: "12px", background: "#F3EDDF", color: "#6B6B6B", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <CreditCard size={24} />
          </div>
          <div style={{ flex: 1 }}>
            <p style={{ fontSize: "0.95rem", fontWeight: 700, color: "#1A1A1A", margin: "0 0 2px" }}>
              Credit / Debit Cards & NetBanking
            </p>
            <p style={{ fontSize: "0.75rem", color: "#6B6B6B", margin: 0 }}>
              Visa, Mastercard, RuPay, Amex via Razorpay
            </p>
          </div>
          <ArrowRight size={18} color="#6B6B6B" />
        </motion.button>

        {/* Cash at Table */}
        <motion.button
          onClick={handleCashPayment}
          disabled={payState === "processing" || !active_order_id}
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.98 }}
          style={{
            padding: "1.25rem",
            borderRadius: "16px",
            background: "#FFFFFF",
            border: "1px solid #E5E0D5",
            boxShadow: "0 2px 8px rgba(0,0,0,0.03)",
            display: "flex",
            alignItems: "center",
            gap: "1rem",
            cursor: "pointer",
            textAlign: "left",
          }}
        >
          <div style={{ width: "48px", height: "48px", borderRadius: "12px", background: "#F3EDDF", color: "#6B6B6B", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Banknote size={24} />
          </div>
          <div style={{ flex: 1 }}>
            <p style={{ fontSize: "0.95rem", fontWeight: 700, color: "#1A1A1A", margin: "0 0 2px" }}>
              Pay Cash at Table
            </p>
            <p style={{ fontSize: "0.75rem", color: "#6B6B6B", margin: 0 }}>
              Staff will collect cash & confirm on POS
            </p>
          </div>
          <ArrowRight size={18} color="#6B6B6B" />
        </motion.button>
      </div>

      {payState === "processing" && (
        <div style={{ textAlign: "center", padding: "1rem" }}>
          <Loader2 size={24} color="#B8962E" className="animate-spin" style={{ margin: "0 auto 0.5rem" }} />
          <p style={{ fontSize: "0.85rem", color: "#6B6B6B" }}>Opening secure payment gateway...</p>
        </div>
      )}

      {error && (
        <div style={{ padding: "0.75rem", borderRadius: "10px", background: "rgba(220, 38, 38, 0.08)", border: "1px solid #DC2626", color: "#DC2626", fontSize: "0.8rem", textAlign: "center", fontWeight: 600 }}>
          {error}
        </div>
      )}

      {!active_order_id && (
        <div style={{ textAlign: "center", padding: "1.5rem" }}>
          <p style={{ fontSize: "0.85rem", color: "#6B6B6B" }}>No active order bill to pay. Please place an order first.</p>
        </div>
      )}
    </div>
  );
}
