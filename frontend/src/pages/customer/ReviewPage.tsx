import { useState } from "react";
import { motion } from "framer-motion";
import { Star, Send, PartyPopper } from "lucide-react";
import { useSessionStore } from "../../store/session-store";
import { useOrderStore } from "../../store/order-store";
import { useCartStore } from "../../store/cart-store";
import { reviewApi } from "../../lib/api";

type ViewState = "review" | "thankyou";

export default function ReviewPage() {
  const { customer_id, table_id, tenant_slug, tenant_name, active_order_id, clearSession } =
    useSessionStore();
  const { clearOrder } = useOrderStore();

  const [view, setView] = useState<ViewState>("review");
  const [rating, setRating] = useState(0);
  const [hoveredStar, setHoveredStar] = useState(0);
  const [comment, setComment] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (rating === 0 || !customer_id || !active_order_id) return;

    setLoading(true);
    try {
      await reviewApi.submit({
        order_id: active_order_id,
        customer_id,
        table_id: table_id || 0,
        rating,
        comment: comment.trim() || undefined,
      });
      setView("thankyou");
    } catch {
      setView("thankyou");
    } finally {
      setLoading(false);
    }
  };

  const handleSkip = () => {
    setView("thankyou");
  };

  const handleEndSession = () => {
    const targetSlug = tenant_slug || window.location.pathname.split("/")[2] || "";
    const targetTable = table_id;
    clearOrder();
    clearSession();
    useCartStore.getState().clearCart();
    try {
      localStorage.removeItem("restaurant_customer_session");
      localStorage.removeItem("restaurant_active_order");
      localStorage.removeItem("shopping-cart-storage");
    } catch {
      // Ignore
    }
    if (targetTable) {
      window.location.href = `/r/${targetSlug}/table/${targetTable}`;
    } else if (targetSlug) {
      window.location.href = `/r/${targetSlug}`;
    } else {
      window.location.href = "/discover";
    }
  };

  // Thank You Screen
  if (view === "thankyou") {
    return (
      <div style={{ padding: "3rem 1.5rem", textAlign: "center", fontFamily: "'Inter', sans-serif" }}>
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 200 }}
          style={{ maxWidth: "420px", margin: "0 auto" }}
        >
          <div style={{ width: "80px", height: "80px", borderRadius: "50%", background: "rgba(184, 150, 46, 0.15)", color: "#B8962E", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 1.25rem" }}>
            <PartyPopper size={44} />
          </div>
          <h1 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.8rem", fontWeight: 700, color: "#1A1A1A", margin: "0 0 0.5rem" }}>
            Thank You for Dining With Us!
          </h1>
          <p style={{ fontSize: "0.85rem", color: "#6B6B6B", marginBottom: "1.5rem", lineHeight: 1.5 }}>
            We hope you had a marvelous experience at <strong>{tenant_name || "Grand Palace Hotel"}</strong>. We look forward to hosting you again soon!
          </p>

          {rating > 0 && (
            <div style={{ display: "flex", justifyContent: "center", gap: "0.4rem", marginBottom: "1.5rem" }}>
              {[1, 2, 3, 4, 5].map((i) => (
                <Star
                  key={i}
                  size={24}
                  color={i <= rating ? "#B8962E" : "#E5E0D5"}
                  fill={i <= rating ? "#B8962E" : "none"}
                />
              ))}
            </div>
          )}

          <button
            onClick={handleEndSession}
            style={{
              padding: "0.85rem 1.5rem",
              borderRadius: "12px",
              border: "none",
              background: "linear-gradient(135deg, #B8962E 0%, #967822 100%)",
              color: "#FFFFFF",
              fontWeight: 700,
              fontSize: "0.85rem",
              cursor: "pointer",
              boxShadow: "0 6px 20px rgba(184, 150, 46, 0.3)",
            }}
          >
            Finish & Return to Table Welcome
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div style={{ padding: "1.5rem", paddingBottom: "6rem", fontFamily: "'Inter', sans-serif" }}>
      <div
        style={{
          maxWidth: "460px",
          margin: "0 auto",
          background: "#FFFFFF",
          borderRadius: "20px",
          border: "1px solid #E5E0D5",
          padding: "2rem 1.5rem",
          boxShadow: "0 10px 30px rgba(0,0,0,0.04)",
          textAlign: "center",
        }}
      >
        <div
          style={{
            width: "56px",
            height: "56px",
            borderRadius: "16px",
            background: "linear-gradient(135deg, #B8962E, #967822)",
            color: "#FFFFFF",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: "1.5rem",
            margin: "0 auto 1rem",
            boxShadow: "0 6px 16px rgba(184, 150, 46, 0.3)",
          }}
        >
          👑
        </div>

        <h2 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.4rem", fontWeight: 700, color: "#1A1A1A", margin: "0 0 0.35rem" }}>
          Rate Your Dining Experience
        </h2>
        <p style={{ fontSize: "0.8rem", color: "#6B6B6B", marginBottom: "1.5rem" }}>
          How was your meal & service at {tenant_name || "Grand Palace Hotel"} today?
        </p>

        {/* 5-Star Rating Selector */}
        <div style={{ display: "flex", justifyContent: "center", gap: "0.6rem", marginBottom: "1.75rem" }}>
          {[1, 2, 3, 4, 5].map((star) => {
            const isFilled = star <= (hoveredStar || rating);
            return (
              <motion.button
                key={star}
                type="button"
                whileHover={{ scale: 1.25, rotate: 5 }}
                whileTap={{ scale: 0.9 }}
                onMouseEnter={() => setHoveredStar(star)}
                onMouseLeave={() => setHoveredStar(0)}
                onClick={() => setRating(star)}
                style={{ border: "none", background: "transparent", cursor: "pointer", padding: "4px" }}
              >
                <Star
                  size={34}
                  color={isFilled ? "#B8962E" : "#E5E0D5"}
                  fill={isFilled ? "#B8962E" : "none"}
                  strokeWidth={1.8}
                />
              </motion.button>
            );
          })}
        </div>

        {/* Guest Feedback Textarea */}
        <div style={{ marginBottom: "1.5rem", textAlign: "left" }}>
          <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#6B6B6B", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "0.4rem" }}>
            Guest Feedback & Comments
          </label>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            rows={3}
            placeholder="Tell us what you loved or how we can improve..."
            style={{ width: "100%", padding: "0.75rem", borderRadius: "12px", border: "1px solid #E5E0D5", background: "#FDFBF7", fontSize: "0.85rem", outline: "none", resize: "none" }}
          />
        </div>

        {/* Action Buttons */}
        <div style={{ display: "flex", gap: "0.75rem" }}>
          <button
            type="button"
            onClick={handleSkip}
            style={{
              flex: 1,
              padding: "0.85rem",
              borderRadius: "12px",
              border: "1px solid #E5E0D5",
              background: "#FFFFFF",
              color: "#6B6B6B",
              fontWeight: 600,
              fontSize: "0.85rem",
              cursor: "pointer",
            }}
          >
            Skip
          </button>

          <button
            type="button"
            onClick={handleSubmit}
            disabled={rating === 0 || loading}
            style={{
              flex: 2,
              padding: "0.85rem",
              borderRadius: "12px",
              border: "none",
              background: rating === 0 ? "#D4CEBF" : "linear-gradient(135deg, #B8962E 0%, #967822 100%)",
              color: "#FFFFFF",
              fontWeight: 700,
              fontSize: "0.85rem",
              cursor: rating === 0 ? "not-allowed" : "pointer",
              boxShadow: rating === 0 ? "none" : "0 6px 20px rgba(184, 150, 46, 0.3)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "0.4rem",
            }}
          >
            <Send size={16} /> Submit Feedback
          </button>
        </div>
      </div>
    </div>
  );
}
