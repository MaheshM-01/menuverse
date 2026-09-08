/**
 * Menu Manager Page — L'Architecture Light Theme
 * Supports "gold" (admin) and "emerald" (staff) themes
 */

import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Plus, MoreVertical, Search, X, Image, Save, BookOpen, Scale } from "lucide-react";

interface MenuManagerProps {
  theme?: "gold" | "emerald";
}

interface Dish {
  id: string;
  name: string;
  desc: string;
  price: number;
  available: boolean;
  image?: string;
  soldOut?: boolean;
}

const categories = ["Starters", "Mains", "Desserts", "Beverages", "Wine List"];

const mockDishes: Record<string, Dish[]> = {
  Starters: [
    { id: "d1", name: "Seared Diver Scallops", desc: "Pea purée, crispy pancetta, lemon verbena foam, micr...", price: 32, available: true },
    { id: "d2", name: "Heirloom Tomato Burrata", desc: "Locally sourced burrata, aged balsamic, basil oil,...", price: 24, available: true },
    { id: "d3", name: "Wagyu Beef Tartare", desc: "Hand-cut wagyu, quail egg yolk, caper emulsion, rye...", price: 38, available: false, soldOut: true },
  ],
  Mains: [
    { id: "d4", name: "Pan-Roasted Sea Bass", desc: "Mediterranean vegetables, saffron sauce, crispy capers", price: 42, available: true },
    { id: "d5", name: "Wagyu Ribeye 300g", desc: "Truffle butter, grilled asparagus, bone marrow jus", price: 68, available: true },
  ],
  Desserts: [
    { id: "d6", name: "Dark Chocolate Fondant", desc: "Valrhona 70%, raspberry coulis, vanilla bean ice cream", price: 18, available: true },
  ],
  Beverages: [
    { id: "d7", name: "Artisan Espresso Martini", desc: "House-infused coffee vodka, Kahlúa, fresh espresso", price: 22, available: true },
  ],
  "Wine List": [
    { id: "d8", name: "Château Margaux 2015", desc: "Premier Grand Cru Classé, Bordeaux", price: 450, available: true },
  ],
};

export default function MenuManagerPage({ theme = "gold" }: MenuManagerProps) {
  const accent = theme === "emerald" ? "#059669" : "#B8962E";
  const accentBg = theme === "emerald" ? "rgba(5,150,105,0.10)" : "rgba(184,150,46,0.10)";

  const T = {
    bg: "#FDFBF7", cardBg: "#FFFFFF", gold: accent, goldLight: accent,
    goldBg: accentBg, textPrimary: "#1A1A1A", textSecondary: "#6B6B6B",
    textMuted: "#9E9E9E", border: "#E5E0D5", success: "#22C55E", danger: "#DC2626",
  };

  const navigate = useNavigate();
  const [activeCat, setActiveCat] = useState("Starters");
  const [searchVal, setSearchVal] = useState("");
  const [showAddModal, setShowAddModal] = useState(false);

  const dishes = mockDishes[activeCat] || [];

  return (
    <div>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "1.5rem", flexWrap: "wrap", gap: "1rem" }}>
        <h1 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "2rem", fontWeight: 700, color: T.textPrimary }}>
          Menu Manager
        </h1>
        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
          <div style={{ position: "relative" }}>
            <Search size={14} color={T.textMuted} style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)" }} />
            <input
              value={searchVal}
              onChange={(e) => setSearchVal(e.target.value)}
              placeholder="Search menu..."
              style={{
                width: "180px", padding: "0.45rem 0.75rem 0.45rem 2rem", borderRadius: "8px",
                border: `1px solid ${T.border}`, background: T.cardBg, color: T.textPrimary,
                fontSize: "0.8rem", outline: "none", fontFamily: "'Inter', sans-serif",
              }}
            />
          </div>
        </div>
      </div>

      {/* Category Tabs */}
      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "1.5rem", flexWrap: "wrap", borderBottom: `1px solid ${T.border}`, paddingBottom: "0.75rem" }}>
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setActiveCat(cat)}
            style={{
              padding: "0.4rem 0.85rem",
              borderRadius: "0",
              border: "none",
              borderBottom: activeCat === cat ? `2px solid ${T.gold}` : "2px solid transparent",
              background: "transparent",
              color: activeCat === cat ? T.gold : T.textMuted,
              fontSize: "0.7rem",
              fontWeight: 700,
              cursor: "pointer",
              textTransform: "uppercase",
              letterSpacing: "0.08em",
              transition: "all 0.15s",
              fontFamily: "'Inter', sans-serif",
              paddingBottom: "0.75rem",
            }}
          >
            {cat}
          </button>
        ))}
        <button
          style={{
            padding: "0.4rem 0.85rem",
            border: "none",
            background: "transparent",
            color: T.gold,
            fontSize: "0.7rem",
            fontWeight: 700,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: "0.3rem",
            fontFamily: "'Inter', sans-serif",
          }}
        >
          <Plus size={14} /> New Category
        </button>
      </div>

      {/* Dish Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: "1rem" }}>
        {/* Add Dish Card */}
        <motion.button
          onClick={() => setShowAddModal(true)}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          style={{
            background: T.cardBg,
            borderRadius: "12px",
            border: `2px dashed ${T.border}`,
            padding: "2rem",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: "0.75rem",
            cursor: "pointer",
            minHeight: "280px",
            transition: "all 0.2s",
          }}
        >
          <div style={{
            width: "48px", height: "48px", borderRadius: "12px",
            background: T.bg, display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <Plus size={24} color={T.textMuted} />
          </div>
          <span style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1rem", fontWeight: 600, color: T.textSecondary }}>
            Add Dish
          </span>
        </motion.button>

        {/* Dish Cards */}
        {dishes.map((dish, i) => (
          <motion.div
            key={dish.id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.08 }}
            style={{
              background: T.cardBg,
              borderRadius: "12px",
              border: `1px solid ${T.border}`,
              overflow: "hidden",
              boxShadow: "0 2px 8px rgba(0,0,0,0.02)",
              opacity: dish.soldOut ? 0.6 : 1,
            }}
          >
            {/* Image Placeholder */}
            <div style={{
              height: "160px",
              background: dish.soldOut
                ? `linear-gradient(135deg, #E5E5E5, #D1D1D1)`
                : `linear-gradient(135deg, ${T.goldBg}, #EAE0C8)`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              position: "relative",
            }}>
              <Image size={32} color={dish.soldOut ? T.textMuted : T.gold} strokeWidth={1} />

              {/* Price Badge */}
              <div style={{
                position: "absolute", top: "10px", right: "10px",
                background: dish.soldOut ? "#888" : T.textPrimary,
                color: "#FFFFFF",
                padding: "0.25rem 0.5rem",
                borderRadius: "6px",
                fontSize: "0.75rem",
                fontWeight: 700,
              }}>
                ${dish.price}
              </div>

              {/* Sold Out Badge */}
              {dish.soldOut && (
                <div style={{
                  position: "absolute", top: "10px", left: "10px",
                  background: "rgba(0,0,0,0.6)", color: "#FFFFFF",
                  padding: "0.2rem 0.5rem", borderRadius: "4px",
                  fontSize: "0.6rem", fontWeight: 700, textTransform: "uppercase",
                }}>
                  86'd (Sold Out)
                </div>
              )}

              {/* Menu dots */}
              <button style={{
                position: "absolute", bottom: "8px", right: "8px",
                background: "rgba(255,255,255,0.8)", border: "none",
                borderRadius: "6px", padding: "4px", cursor: "pointer",
              }}>
                <MoreVertical size={14} color={T.textSecondary} />
              </button>
            </div>

            {/* Details */}
            <div style={{ padding: "1rem" }}>
              <h3 style={{
                fontFamily: "'Playfair Display', Georgia, serif",
                fontSize: "0.95rem", fontWeight: 700, color: T.textPrimary,
                marginBottom: "0.3rem", lineHeight: 1.3,
              }}>
                {dish.name}
              </h3>
              <p style={{ fontSize: "0.75rem", color: T.textMuted, lineHeight: 1.5, marginBottom: "0.75rem" }}>
                {dish.desc}
              </p>

              <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{
                    display: "flex", alignItems: "center", gap: "0.35rem",
                    fontSize: "0.65rem", fontWeight: 700, textTransform: "uppercase",
                    color: dish.available ? T.success : T.danger,
                  }}>
                    <span style={{ width: "6px", height: "6px", borderRadius: "50%", background: dish.available ? T.success : T.danger }} />
                    {dish.available ? "Available" : "Unavailable"}
                  </span>
                  <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                    <button
                      onClick={() => navigate(`/admin/recipes?dishId=${dish.id}`)}
                      style={{
                        background: T.goldBg, border: `1px solid ${T.gold}`,
                        color: T.gold, fontSize: "0.65rem", fontWeight: 700,
                        padding: "0.2rem 0.45rem", borderRadius: "4px",
                        cursor: "pointer", display: "flex", alignItems: "center", gap: "0.25rem",
                      }}
                      title="Configure Yield-Aware Recipe BOM"
                    >
                      <Scale size={11} /> BOM
                    </button>
                    <button style={{
                      background: "none", border: "none",
                      color: T.gold, fontSize: "0.7rem", fontWeight: 700,
                      cursor: "pointer", textTransform: "uppercase", letterSpacing: "0.06em",
                    }}>
                      Edit
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        ))}
      </div>

      {/* Add Dish Modal */}
      <AnimatePresence>
        {showAddModal && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowAddModal(false)}
              style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.3)", zIndex: 100 }}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              style={{
                position: "fixed", top: "50%", left: "50%",
                transform: "translate(-50%, -50%)", zIndex: 110,
                background: T.cardBg, borderRadius: "16px",
                border: `1px solid ${T.border}`,
                padding: "2rem", width: "90%", maxWidth: "480px",
                boxShadow: "0 20px 60px rgba(0,0,0,0.12)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem" }}>
                <h2 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.3rem", fontWeight: 700, color: T.textPrimary }}>
                  Add New Dish
                </h2>
                <button onClick={() => setShowAddModal(false)} style={{ background: "none", border: "none", color: T.textMuted, cursor: "pointer" }}>
                  <X size={20} />
                </button>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                {["Dish Name", "Description", "Price"].map((label) => (
                  <div key={label}>
                    <label style={{ display: "block", fontSize: "0.7rem", fontWeight: 700, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "0.3rem" }}>
                      {label}
                    </label>
                    <input
                      placeholder={label}
                      style={{
                        width: "100%", padding: "0.6rem 0.75rem", borderRadius: "8px",
                        border: `1px solid ${T.border}`, background: T.bg, color: T.textPrimary,
                        fontSize: "0.85rem", outline: "none", boxSizing: "border-box",
                      }}
                    />
                  </div>
                ))}
                <button style={{
                  width: "100%", padding: "0.7rem", borderRadius: "8px",
                  border: "none", background: T.gold, color: "#FFFFFF",
                  fontSize: "0.8rem", fontWeight: 700, cursor: "pointer",
                  display: "flex", alignItems: "center", justifyContent: "center", gap: "0.4rem",
                  textTransform: "uppercase", letterSpacing: "0.06em",
                }}>
                  <Save size={16} /> Save Dish
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
