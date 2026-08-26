/**
 * Screen 8: 5-Star Review
 * - Animated star rating with Framer Motion scale bounce
 * - Comment textarea
 * - Submit / Skip
 * - Thank you screen after submission
 */

import { useState } from "react";
import { motion } from "framer-motion";
import { Star, Send, PartyPopper, X } from "lucide-react";
import { useSessionStore } from "../../store/session-store";
import { useOrderStore } from "../../store/order-store";
import { useCartStore } from "../../store/cart-store";
import { reviewApi } from "../../lib/api";

type ViewState = "review" | "thankyou";

export default function ReviewPage() {
  const { customer_id, table_id, tenant_slug, active_order_id, clearSession } =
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
      // Still show thank you even if API fails
      setView("thankyou");
    } finally {
      setLoading(false);
    }
  };

  const handleSkip = () => {
    setView("thankyou");
  };

  const handleEndSession = () => {
    const targetSlug = tenant_slug || "hot-chill-resto";
    const targetTable = table_id || 1;
    clearOrder();
    clearSession();
    useCartStore.getState().clearCart();
    localStorage.removeItem("restaurant_customer_session");
    localStorage.removeItem("restaurant_active_order");
    localStorage.removeItem("shopping-cart-storage");
    window.location.href = `/r/${targetSlug}/table/${targetTable}`;
  };

  // Thank You Screen
  if (view === "thankyou") {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] p-4">
        <motion.div
          initial={{ scale: 0.5, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 200 }}
          className="text-center max-w-sm mx-auto"
        >
          <motion.div
            animate={{ y: [0, -10, 0], rotate: [0, 5, -5, 0] }}
            transition={{ duration: 2, repeat: Infinity }}
            className="text-6xl mb-6"
          >
            <PartyPopper size={64} className="text-amber-400 mx-auto" />
          </motion.div>
          <h1 className="text-3xl font-bold gradient-text mb-3">Thank You!</h1>
          <p className="text-[var(--color-text-secondary)] mb-8">
            We hope you enjoyed your dining experience at Neural Bites. See you
            again soon!
          </p>

          {rating > 0 && (
            <div className="flex justify-center gap-1 mb-6">
              {[1, 2, 3, 4, 5].map((i) => (
                <Star
                  key={i}
                  size={24}
                  className={
                    i <= rating
                      ? "text-amber-400 fill-amber-400"
                      : "text-[var(--color-text-muted)]"
                  }
                />
              ))}
            </div>
          )}

          <button
            onClick={handleEndSession}
            className="px-8 py-3 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-600 text-white font-semibold cursor-pointer"
          >
            End Session
          </button>
        </motion.div>
      </div>
    );
  }

  // Review Form
  return (
    <div className="p-4 flex flex-col items-center justify-center min-h-[60vh]">
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md"
      >
        <div className="glass rounded-2xl p-6 glow-purple">
          {/* Header */}
          <div className="text-center mb-6">
            <h2 className="text-xl font-bold mb-1">How was your experience?</h2>
            <p className="text-sm text-[var(--color-text-muted)]">
              Your feedback helps us improve
            </p>
          </div>

          {/* Star Rating */}
          <div className="flex justify-center gap-3 mb-8">
            {[1, 2, 3, 4, 5].map((i) => (
              <motion.button
                key={i}
                onMouseEnter={() => setHoveredStar(i)}
                onMouseLeave={() => setHoveredStar(0)}
                onClick={() => setRating(i)}
                whileHover={{ scale: 1.2 }}
                whileTap={{ scale: 0.9 }}
                className="focus:outline-none cursor-pointer"
              >
                <Star
                  size={40}
                  className={`transition-colors ${
                    i <= (hoveredStar || rating)
                      ? "text-amber-400 fill-amber-400"
                      : "text-[var(--color-text-muted)]"
                  }`}
                />
              </motion.button>
            ))}
          </div>

          {/* Rating label */}
          {rating > 0 && (
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-center text-sm mb-4 text-[var(--color-text-secondary)]"
            >
              {rating === 1 && "Poor"}
              {rating === 2 && "Fair"}
              {rating === 3 && "Good"}
              {rating === 4 && "Great!"}
              {rating === 5 && "Excellent!"}
            </motion.p>
          )}

          {/* Comment */}
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Tell us what you think... (optional)"
            rows={3}
            className="w-full px-4 py-3 rounded-xl bg-white/5 border border-[var(--color-border)] text-white text-sm placeholder:text-[var(--color-text-muted)] focus:outline-none focus:border-purple-500 resize-none transition-colors mb-6"
          />

          {/* Actions */}
          <div className="space-y-3">
            <motion.button
              onClick={handleSubmit}
              disabled={rating === 0 || loading}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-600 text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <motion.div
                  animate={{ rotate: 360 }}
                  transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                  className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full"
                />
              ) : (
                <>
                  <Send size={16} />
                  Submit Review
                </>
              )}
            </motion.button>

            <button
              onClick={handleSkip}
              className="w-full py-2.5 text-sm text-[var(--color-text-muted)] flex items-center justify-center gap-1 hover:text-[var(--color-text-secondary)] transition-colors cursor-pointer"
            >
              <X size={14} />
              Skip
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
