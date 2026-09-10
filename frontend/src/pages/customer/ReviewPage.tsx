import { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Star,
  Send,
  PartyPopper,
  Gamepad2,
  Trophy,
  Sparkles,
  MessageSquare,
  Flame,
  CheckCircle2,
} from "lucide-react";
import { useSessionStore } from "../../store/session-store";
import { useOrderStore } from "../../store/order-store";
import { useCartStore } from "../../store/cart-store";
import { reviewApi } from "../../lib/api";
import ChessLounge from "../../components/entertainment/ChessLounge";
import TicTacToeGame from "../../components/entertainment/TicTacToeGame";
import BillRouletteGame from "../../components/entertainment/BillRouletteGame";

type ViewState = "hub" | "thankyou";
type HubTab = "games" | "review";

const COMPLIMENT_TAGS = [
  "🍛 Delicious Food",
  "⚡ Super Fast Service",
  "✨ Grand Ambiance",
  "♟️ Loved the Chess Game!",
  "👨‍🍳 Chef's Excellence",
  "🍹 Perfect Drinks",
];

export default function ReviewPage() {
  const location = useLocation();
  const { pathname, search } = location;
  const {
    customer_id,
    table_id,
    tenant_slug,
    tenant_name,
    active_order_id,
    clearSession,
  } = useSessionStore();
  const { clearOrder } = useOrderStore();

  // If user arrives via /review route specifically, start on review tab; otherwise start on games
  const [activeTab, setActiveTab] = useState<HubTab>(() => {
    if (pathname.endsWith("/review")) return "review";
    return "games";
  });

  const searchParams = new URLSearchParams(search);
  const initialGameParam = searchParams.get("game") as
    | "chess"
    | "tictactoe"
    | "roulette"
    | null;
  const [selectedGame, setSelectedGame] = useState<
    "chess" | "tictactoe" | "roulette"
  >(
    initialGameParam && ["chess", "tictactoe", "roulette"].includes(initialGameParam)
      ? initialGameParam
      : "tictactoe"
  );

  const [view, setView] = useState<ViewState>("hub");
  const [rating, setRating] = useState(0);
  const [hoveredStar, setHoveredStar] = useState(0);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [comment, setComment] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (pathname.endsWith("/review")) {
      setActiveTab("review");
    } else if (pathname.endsWith("/entertainment")) {
      setActiveTab("games");
    }
    const g = new URLSearchParams(search).get("game");
    if (g === "roulette" || g === "tictactoe" || g === "chess") {
      setSelectedGame(g);
      setActiveTab("games");
    }
  }, [pathname, search]);

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) => {
      const exists = prev.includes(tag);
      const updated = exists ? prev.filter((t) => t !== tag) : [...prev, tag];
      return updated;
    });
  };

  const handleSubmit = async () => {
    if (rating === 0 || !customer_id || !active_order_id) return;

    setLoading(true);
    try {
      const combinedComment = [
        ...selectedTags,
        comment.trim(),
      ]
        .filter(Boolean)
        .join(" | ");

      await reviewApi.submit({
        order_id: active_order_id,
        customer_id,
        table_id: table_id || 0,
        rating,
        comment: combinedComment || undefined,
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
    const targetSlug =
      tenant_slug || window.location.pathname.split("/")[2] || "";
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
      <div
        style={{
          padding: "3rem 1.5rem",
          textAlign: "center",
          fontFamily: "'Inter', sans-serif",
        }}
      >
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 200 }}
          style={{ maxWidth: "420px", margin: "0 auto" }}
        >
          <div
            style={{
              width: "80px",
              height: "80px",
              borderRadius: "50%",
              background: "rgba(184, 150, 46, 0.15)",
              color: "#B8962E",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              margin: "0 auto 1.25rem",
            }}
          >
            <PartyPopper size={44} />
          </div>
          <h1
            style={{
              fontFamily: "'Playfair Display', Georgia, serif",
              fontSize: "1.8rem",
              fontWeight: 700,
              color: "#1A1A1A",
              margin: "0 0 0.5rem",
            }}
          >
            Thank You for Dining With Us!
          </h1>
          <p
            style={{
              fontSize: "0.85rem",
              color: "#6B6B6B",
              marginBottom: "1.5rem",
              lineHeight: 1.5,
            }}
          >
            We hope you had a marvelous experience at{" "}
            <strong>{tenant_name || "Grand Palace Hotel"}</strong>. We look
            forward to hosting you again soon!
          </p>

          {rating > 0 && (
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                gap: "0.4rem",
                marginBottom: "1.5rem",
              }}
            >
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

          <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
            <button
              onClick={() => {
                setView("hub");
                setActiveTab("games");
              }}
              style={{
                padding: "0.85rem 1.5rem",
                borderRadius: "12px",
                border: "1.5px solid #C5A572",
                background: "#FFFFFF",
                color: "#8E6930",
                fontWeight: 700,
                fontSize: "0.85rem",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "0.4rem",
              }}
            >
              <Gamepad2 size={18} /> Play More Chess Games
            </button>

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
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div
      style={{
        padding: "1rem",
        paddingBottom: "6rem",
        maxWidth: "600px",
        margin: "0 auto",
        fontFamily: "'Inter', sans-serif",
      }}
    >
      {/* Top Header */}
      <div style={{ marginBottom: "1rem", textAlign: "center" }}>
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "0.4rem",
            padding: "0.25rem 0.75rem",
            borderRadius: "20px",
            background: "rgba(184, 150, 46, 0.12)",
            border: "1px solid rgba(184, 150, 46, 0.3)",
            color: "#8E6930",
            fontSize: "0.72rem",
            fontWeight: 800,
            marginBottom: "0.4rem",
          }}
        >
          <Sparkles size={13} color="#B8962E" />
          <span>TABLE #{table_id || 2} ENTERTAINMENT</span>
        </div>

        <h2
          style={{
            fontFamily: "'Playfair Display', Georgia, serif",
            fontSize: "1.45rem",
            fontWeight: 800,
            color: "#1A1A1A",
            margin: "0.15rem 0 0.3rem",
            letterSpacing: "-0.01em",
          }}
        >
          Dining Entertainment Hub 🎪
        </h2>
        <p style={{ fontSize: "0.78rem", color: "#6B6557", margin: 0 }}>
          Play Chess games, solve 3-move puzzles & share your dining review!
        </p>
      </div>

      {/* Segmented Tab Switcher */}
      <div
        style={{
          display: "flex",
          background: "#EAE3D2",
          padding: "4px",
          borderRadius: "14px",
          marginBottom: "1.25rem",
          boxShadow: "inset 0 1px 3px rgba(0,0,0,0.08)",
        }}
      >
        <button
          onClick={() => setActiveTab("games")}
          style={{
            flex: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "0.4rem",
            padding: "0.6rem",
            borderRadius: "10px",
            border: "none",
            fontSize: "0.78rem",
            fontWeight: 700,
            cursor: "pointer",
            background: activeTab === "games" ? "#FFFFFF" : "transparent",
            color: activeTab === "games" ? "#1A1A1A" : "#6B6557",
            boxShadow:
              activeTab === "games" ? "0 2px 8px rgba(0,0,0,0.12)" : "none",
            transition: "all 0.2s ease",
          }}
        >
          <Gamepad2 size={16} color={activeTab === "games" ? "#B8962E" : "#888"} />
          <span>Chess & Games</span>
        </button>

        <button
          onClick={() => setActiveTab("review")}
          style={{
            flex: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "0.4rem",
            padding: "0.6rem",
            borderRadius: "10px",
            border: "none",
            fontSize: "0.78rem",
            fontWeight: 700,
            cursor: "pointer",
            background: activeTab === "review" ? "#FFFFFF" : "transparent",
            color: activeTab === "review" ? "#1A1A1A" : "#6B6557",
            boxShadow:
              activeTab === "review" ? "0 2px 8px rgba(0,0,0,0.12)" : "none",
            transition: "all 0.2s ease",
          }}
        >
          <Star size={16} color={activeTab === "review" ? "#B8962E" : "#888"} />
          <span>Rate & Review</span>
        </button>
      </div>

      {/* TAB CONTENT */}
      <AnimatePresence mode="wait">
        {activeTab === "games" ? (
          <motion.div
            key="games-tab"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
          >
            {/* Game Selector Switcher */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, 1fr)",
                gap: "0.5rem",
                marginBottom: "1rem",
              }}
            >
              <button
                onClick={() => setSelectedGame("tictactoe")}
                style={{
                  padding: "0.6rem 0.35rem",
                  borderRadius: "14px",
                  border:
                    selectedGame === "tictactoe"
                      ? "1.5px solid #B8962E"
                      : "1px solid #E5DFD3",
                  background:
                    selectedGame === "tictactoe"
                      ? "linear-gradient(145deg, #1C1A17 0%, #2A2621 100%)"
                      : "#FFFFFF",
                  color: selectedGame === "tictactoe" ? "#FAF7EE" : "#555555",
                  fontWeight: 700,
                  fontSize: "0.72rem",
                  cursor: "pointer",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: "0.2rem",
                  boxShadow:
                    selectedGame === "tictactoe"
                      ? "0 4px 14px rgba(184, 150, 46, 0.25)"
                      : "none",
                  transition: "all 0.2s ease",
                }}
              >
                <span style={{ fontSize: "1.2rem" }}>⭕</span>
                <span>Tic-Tac-Toe</span>
                <span
                  style={{
                    fontSize: "0.58rem",
                    color: selectedGame === "tictactoe" ? "#F5D77F" : "#888888",
                    fontWeight: 600,
                  }}
                >
                  Live 1-on-1
                </span>
              </button>

              <button
                onClick={() => setSelectedGame("roulette")}
                style={{
                  padding: "0.6rem 0.35rem",
                  borderRadius: "14px",
                  border:
                    selectedGame === "roulette"
                      ? "1.5px solid #B8962E"
                      : "1px solid #E5DFD3",
                  background:
                    selectedGame === "roulette"
                      ? "linear-gradient(145deg, #1C1A17 0%, #2A2621 100%)"
                      : "#FFFFFF",
                  color: selectedGame === "roulette" ? "#FAF7EE" : "#555555",
                  fontWeight: 700,
                  fontSize: "0.72rem",
                  cursor: "pointer",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: "0.2rem",
                  boxShadow:
                    selectedGame === "roulette"
                      ? "0 4px 14px rgba(184, 150, 46, 0.25)"
                      : "none",
                  transition: "all 0.2s ease",
                }}
              >
                <span style={{ fontSize: "1.2rem" }}>🎲</span>
                <span>Bill Roulette</span>
                <span
                  style={{
                    fontSize: "0.58rem",
                    color: selectedGame === "roulette" ? "#F5D77F" : "#888888",
                    fontWeight: 600,
                  }}
                >
                  Who Pays?
                </span>
              </button>

              <button
                onClick={() => setSelectedGame("chess")}
                style={{
                  padding: "0.6rem 0.35rem",
                  borderRadius: "14px",
                  border:
                    selectedGame === "chess"
                      ? "1.5px solid #B8962E"
                      : "1px solid #E5DFD3",
                  background:
                    selectedGame === "chess"
                      ? "linear-gradient(145deg, #1C1A17 0%, #2A2621 100%)"
                      : "#FFFFFF",
                  color: selectedGame === "chess" ? "#FAF7EE" : "#555555",
                  fontWeight: 700,
                  fontSize: "0.72rem",
                  cursor: "pointer",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: "0.2rem",
                  boxShadow:
                    selectedGame === "chess"
                      ? "0 4px 14px rgba(184, 150, 46, 0.25)"
                      : "none",
                  transition: "all 0.2s ease",
                }}
              >
                <span style={{ fontSize: "1.2rem" }}>♟️</span>
                <span>Chess Lounge</span>
                <span
                  style={{
                    fontSize: "0.58rem",
                    color: selectedGame === "chess" ? "#F5D77F" : "#888888",
                    fontWeight: 600,
                  }}
                >
                  Solo & Puzzles
                </span>
              </button>
            </div>

            {/* Active Game Dynamic Render */}
            <AnimatePresence mode="wait">
              {selectedGame === "tictactoe" && (
                <motion.div
                  key="game-ttt"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.15 }}
                >
                  <TicTacToeGame />
                </motion.div>
              )}

              {selectedGame === "roulette" && (
                <motion.div
                  key="game-roulette"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.15 }}
                >
                  <BillRouletteGame />
                </motion.div>
              )}

              {selectedGame === "chess" && (
                <motion.div
                  key="game-chess"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.15 }}
                >
                  <ChessLounge tableNumber={table_id || 2} defaultExpanded={true} />
                </motion.div>
              )}
            </AnimatePresence>

            {/* Table Companion Fun Card */}
            <div
              style={{
                background: "linear-gradient(135deg, #FAF7EE 0%, #F5EFE0 100%)",
                borderRadius: "16px",
                border: "1px solid #E5DFD3",
                padding: "1rem 1.15rem",
                marginTop: "1rem",
                display: "flex",
                alignItems: "flex-start",
                gap: "0.75rem",
              }}
            >
              <div
                style={{
                  width: "36px",
                  height: "36px",
                  borderRadius: "10px",
                  background: "#B8962E",
                  color: "#FFFFFF",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "1.1rem",
                  flexShrink: 0,
                }}
              >
                👑
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: "0.82rem", fontWeight: 800, color: "#1A1A1A" }}>
                  Table Companion Challenge
                </div>
                <p
                  style={{
                    fontSize: "0.72rem",
                    color: "#6B6557",
                    margin: "3px 0 0.6rem",
                    lineHeight: 1.4,
                  }}
                >
                  Dining with friends or family? Switch to <strong>Pass & Play</strong>{" "}
                  mode and take turns on the table screen!
                </p>
                <button
                  onClick={() => setActiveTab("review")}
                  style={{
                    background: "#FFFFFF",
                    border: "1px solid #D5CBBB",
                    borderRadius: "8px",
                    padding: "0.35rem 0.75rem",
                    color: "#8E6930",
                    fontSize: "0.7rem",
                    fontWeight: 700,
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "0.3rem",
                  }}
                >
                  <span>Ready to Review Experience? Tap Here</span> ➔
                </button>
              </div>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="review-tab"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
          >
            <div
              style={{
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

              <h2
                style={{
                  fontFamily: "'Playfair Display', Georgia, serif",
                  fontSize: "1.35rem",
                  fontWeight: 700,
                  color: "#1A1A1A",
                  margin: "0 0 0.35rem",
                }}
              >
                Rate Your Dining Experience
              </h2>
              <p
                style={{
                  fontSize: "0.8rem",
                  color: "#6B6B6B",
                  marginBottom: "1.5rem",
                }}
              >
                How was your meal & service at{" "}
                <strong>{tenant_name || "Grand Palace Hotel"}</strong> today?
              </p>

              {/* 5-Star Rating Selector */}
              <div
                style={{
                  display: "flex",
                  justifyContent: "center",
                  gap: "0.6rem",
                  marginBottom: "1.5rem",
                }}
              >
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
                      style={{
                        border: "none",
                        background: "transparent",
                        cursor: "pointer",
                        padding: "4px",
                      }}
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

              {/* Compliments Chips */}
              <div style={{ marginBottom: "1.25rem", textAlign: "left" }}>
                <label
                  style={{
                    display: "block",
                    fontSize: "0.72rem",
                    fontWeight: 700,
                    color: "#8E8373",
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                    marginBottom: "0.5rem",
                  }}
                >
                  Quick Compliments
                </label>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
                  {COMPLIMENT_TAGS.map((tag) => {
                    const isSelected = selectedTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleTag(tag)}
                        style={{
                          padding: "0.35rem 0.65rem",
                          borderRadius: "20px",
                          border: isSelected
                            ? "1.5px solid #B8962E"
                            : "1px solid #E5DFD3",
                          background: isSelected ? "#FEF9EE" : "#FFFFFF",
                          color: isSelected ? "#8E6930" : "#554A3A",
                          fontSize: "0.72rem",
                          fontWeight: isSelected ? 700 : 500,
                          cursor: "pointer",
                          transition: "all 0.15s ease",
                        }}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Guest Feedback Textarea */}
              <div style={{ marginBottom: "1.5rem", textAlign: "left" }}>
                <label
                  style={{
                    display: "block",
                    fontSize: "0.72rem",
                    fontWeight: 700,
                    color: "#8E8373",
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                    marginBottom: "0.4rem",
                  }}
                >
                  Guest Feedback & Comments
                </label>
                <textarea
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  rows={3}
                  placeholder="Tell us what you loved or how we can improve..."
                  style={{
                    width: "100%",
                    padding: "0.75rem",
                    borderRadius: "12px",
                    border: "1px solid #E5E0D5",
                    background: "#FDFBF7",
                    fontSize: "0.82rem",
                    outline: "none",
                    resize: "none",
                    boxSizing: "border-box",
                  }}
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
                    background:
                      rating === 0
                        ? "#D4CEBF"
                        : "linear-gradient(135deg, #B8962E 0%, #967822 100%)",
                    color: "#FFFFFF",
                    fontWeight: 700,
                    fontSize: "0.85rem",
                    cursor: rating === 0 ? "not-allowed" : "pointer",
                    boxShadow:
                      rating === 0
                        ? "none"
                        : "0 6px 20px rgba(184, 150, 46, 0.3)",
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
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
