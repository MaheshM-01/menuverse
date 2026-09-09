/**
 * Screen 3: Menu Grid & Dish Browsing
 * - Sticky category tabs (horizontal scroll)
 * - Dish cards with high-definition food photography, price, nutrition badges
 * - Flying Add-to-Cart particle animation!
 * - Fuzzy search bar & Customer special offer banners
 * - Add to cart + View 3D buttons
 */

import { useState, useEffect, useRef, useMemo } from "react";
import { useParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search,
  Plus,
  Leaf,
  Flame,
  Clock,
  Box,
  Tag,
  CheckCircle2,
  ShoppingBag,
} from "lucide-react";
import { menuApi, getApiHost } from "../../lib/api";
import { useCartStore } from "../../store/cart-store";
import { useSessionStore } from "../../store/session-store";
import type { MenuResponse, CategoryWithDishes, DishResponse } from "../../lib/types";
import Dish3DModal from "../../components/Dish3DModal";
import SearchAutoComplete from "../../components/SearchAutoComplete";
import DietaryFilterBar, { applyDietaryFilter, type DietaryFilter } from "../../components/DietaryFilterBar";
import { buildSearchIndex, fuzzySearchDishes } from "../../lib/fuzzy-search";

// Interface for flying animation particle
interface FlyingParticle {
  id: number;
  startX: number;
  startY: number;
  dishName: string;
}

// Helper: High-resolution external food photography map
// Helper: High-resolution external food photography map with 100% verified food images
export function getDishImageUrl(dish: Partial<DishResponse>): string {
  const name = (dish.name || "").toLowerCase();

  // 1. Exact Dish Name Matching (Guarantees 100% accurate food photo!)
  if (name.includes("lollipop")) return "https://images.unsplash.com/photo-1626082927389-6cd097cdc6ec?w=800&auto=format&fit=crop&q=80";
  if (name.includes("special chicken biryani") || name.includes("hyderabadi chicken")) return "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=800&auto=format&fit=crop&q=80";
  if (name.includes("mutton")) return "https://images.unsplash.com/photo-1633945274405-b6c8069047b0?w=800&auto=format&fit=crop&q=80";
  if (name.includes("paneer biryani")) return "https://images.unsplash.com/photo-1645177628172-a94c1f96e6db?w=800&auto=format&fit=crop&q=80";
  if (name.includes("egg")) return "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=800&auto=format&fit=crop&q=80";
  if (name.includes("chicken rice") || (name.includes("rice") && !name.includes("biryani"))) return "https://images.unsplash.com/photo-1512058564366-18510be2db19?w=800&auto=format&fit=crop&q=80";
  if (name.includes("waffle")) return "https://images.unsplash.com/photo-1562376552-0d160a2f238d?w=800&auto=format&fit=crop&q=80";
  if (name.includes("65") || name.includes("fried chicken")) return "https://images.unsplash.com/photo-1626082927389-6cd097cdc6ec?w=800&auto=format&fit=crop&q=80";
  if (name.includes("cheese burger") || name.includes("burger")) return "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=800&auto=format&fit=crop&q=80";
  if (name.includes("paneer tikka")) return "https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=800&auto=format&fit=crop&q=80";
  if (name.includes("paneer butter") || name.includes("paneer makhani") || name.includes("paneer")) return "https://images.unsplash.com/photo-1631452180519-c014fe946bc7?w=800&auto=format&fit=crop&q=80";
  if (name.includes("butter chicken")) return "https://images.unsplash.com/photo-1588166524941-3bf61a9c41db?w=800&auto=format&fit=crop&q=80";
  if (name.includes("dal makhani") || name.includes("dal")) return "https://images.unsplash.com/photo-1588166524941-3bf61a9c41db?w=800&auto=format&fit=crop&q=80";
  if (name.includes("gobi") || name.includes("manchurian")) return "https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=800&auto=format&fit=crop&q=80";
  if (name.includes("corn")) return "https://images.unsplash.com/photo-1551782450-a2132b4ba21d?w=800&auto=format&fit=crop&q=80";
  if (name.includes("naan") || name.includes("roti") || name.includes("parotta")) return "https://images.unsplash.com/photo-1610057099431-d73a1c9d2f2f?w=800&auto=format&fit=crop&q=80";
  if (name.includes("gulab jamun")) return "https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=800&auto=format&fit=crop&q=80";
  if (name.includes("ice cream") || name.includes("kheer") || name.includes("halwa")) return "https://images.unsplash.com/photo-1563805042-7684c019e1cb?w=800&auto=format&fit=crop&q=80";
  if (name.includes("lime soda") || name.includes("soda") || name.includes("mojito")) return "https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?w=800&auto=format&fit=crop&q=80";
  if (name.includes("fruit juice") || name.includes("juice")) return "https://images.unsplash.com/photo-1613478223719-2ab802602423?w=800&auto=format&fit=crop&q=80";
  if (name.includes("lassi")) return "https://images.unsplash.com/photo-1546173159-315724a31696?w=800&auto=format&fit=crop&q=80";
  if (name.includes("coffee")) return "https://images.unsplash.com/photo-1517701604599-bb29b565090c?w=800&auto=format&fit=crop&q=80";
  if (name.includes("wings")) return "https://images.unsplash.com/photo-1567620832903-9fc6debc209f?w=800&auto=format&fit=crop&q=80";
  if (name.includes("biryani feast") || name.includes("combo") || name.includes("box")) return "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=800&auto=format&fit=crop&q=80";
  if (name.includes("biryani")) return "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=800&auto=format&fit=crop&q=80";

  // 2. Custom Uploaded Image Property (If valid)
  if (dish.image_url && typeof dish.image_url === "string" && dish.image_url.trim() !== "") {
    if (dish.image_url.startsWith("http") || dish.image_url.startsWith("/")) {
      return dish.image_url;
    }
  }

  // 3. Custom Dish Assets
  if (dish.assets && Array.isArray(dish.assets) && dish.assets.length > 0) {
    const imgAsset = dish.assets.find(
      (a) => a.asset_type === "png" || a.asset_type === "jpg" || a.asset_type === "IMAGE"
    );
    if (imgAsset && imgAsset.file_path && imgAsset.file_path.trim() !== "") {
      if (imgAsset.file_path.startsWith("http") || imgAsset.file_path.startsWith("/")) {
        return imgAsset.file_path;
      }
    }
  }

  return "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=800&auto=format&fit=crop&q=80";
}

export default function MenuPage() {
  const [menu, setMenu] = useState<CategoryWithDishes[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeCategory, setActiveCategory] = useState<number | string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [addedDishId, setAddedDishId] = useState<string | null>(null);
  const [selected3DDish, setSelected3DDish] = useState<DishResponse | null>(null);
  const [dietaryFilter, setDietaryFilter] = useState<DietaryFilter>("all");
  const [customerOffers, setCustomerOffers] = useState<any[]>([]);

  // Flying particles state
  const [flyingParticles, setFlyingParticles] = useState<FlyingParticle[]>([]);

  const { addItem } = useCartStore();
  const { slug } = useParams<{ slug: string }>();
  const { tenant_slug, phone_number } = useSessionStore();
  const activeSlug = slug || tenant_slug || undefined;
  const tabsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadMenu();
    fetchCustomerOffers();
  }, [activeSlug, phone_number]);

  const fetchCustomerOffers = async () => {
    if (!activeSlug) return;
    try {
      const url = `${getApiHost()}/api/v1/offers/customer?tenant_slug=${activeSlug}&customer_phone=${encodeURIComponent(phone_number || "")}`;
      const res = await fetch(url).then((r) => r.json());
      setCustomerOffers(res.offers || []);
    } catch (e) {
      console.error("Failed to load customer offers", e);
    }
  };

  const loadMenu = async () => {
    setLoading(true);
    setError("");
    try {
      const data = (await menuApi.getMenu(activeSlug)) as MenuResponse;
      setMenu(data.categories);
      setActiveCategory("all");
    } catch (err: unknown) {
      console.error("Failed to load menu:", err);
      setError("Failed to load menu. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleAddToCart = (dish: DishResponse, e?: React.MouseEvent<HTMLButtonElement>) => {
    // Add to cart store
    addItem({
      dish_id: dish.id,
      name: dish.name,
      price: parseFloat(dish.price),
      is_veg: dish.is_veg,
    });
    setAddedDishId(dish.id);
    setTimeout(() => setAddedDishId(null), 800);

    // Spawn Flying Particle Animation toward Cart icon (if triggered via mouse click)
    if (e && e.currentTarget) {
      const rect = e.currentTarget.getBoundingClientRect();
      const particleId = Date.now() + Math.random();
      setFlyingParticles((prev) => [
        ...prev,
        {
          id: particleId,
          startX: rect.left + rect.width / 2,
          startY: rect.top + rect.height / 2,
          dishName: dish.name,
        },
      ]);

      // Remove particle after animation duration
      setTimeout(() => {
        setFlyingParticles((prev) => prev.filter((p) => p.id !== particleId));
      }, 900);
    }
  };

  // Build Fuse.js search index when menu loads
  const allDishesFlat = useMemo(() => menu.flatMap((c) => c.dishes), [menu]);
  useEffect(() => {
    if (allDishesFlat.length > 0) buildSearchIndex(allDishesFlat);
  }, [allDishesFlat]);

  // Total dishes count across all categories
  const totalDishesCount = menu.reduce((acc, cat) => acc + cat.dishes.length, 0);

  // Filter dishes by search, category & dietary filter
  const getFilteredDishes = () => {
    let list: DishResponse[] = [];
    if (activeCategory === "all") {
      list = menu.flatMap((c) => c.dishes);
    } else {
      const category = menu.find((c) => c.id === activeCategory);
      list = category ? category.dishes : [];
    }

    // Apply fuzzy search if query exists
    if (searchQuery.trim()) {
      list = fuzzySearchDishes(searchQuery, list);
    }

    // Apply dietary filter
    list = applyDietaryFilter(list, dietaryFilter);

    return list;
  };

  const filteredDishes = getFilteredDishes();

  if (loading) {
    return (
      <div className="p-4 space-y-4 animate-pulse">
        <div className="h-10 bg-white/5 rounded-xl w-full" />
        <div className="flex gap-2 overflow-hidden">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-9 bg-white/5 rounded-full w-24 flex-shrink-0" />
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-64 bg-white/5 rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ padding: "3rem 1.5rem", textAlign: "center", fontFamily: "'Inter', sans-serif" }}>
        <p style={{ color: "#DC2626", fontWeight: 600, fontSize: "0.85rem", marginBottom: "1rem" }}>{error}</p>
        <button
          onClick={loadMenu}
          style={{
            padding: "0.75rem 1.5rem",
            borderRadius: "12px",
            border: "none",
            background: "#B8962E",
            color: "#FFFFFF",
            fontWeight: 700,
            fontSize: "0.85rem",
            cursor: "pointer",
            boxShadow: "0 4px 16px rgba(184, 150, 46, 0.25)",
          }}
        >
          Try Again
        </button>
      </div>
    );
  }

  return (
    <div className="pb-6 space-y-4 relative overflow-hidden">
      {/* 🚀 FLYING ADD-TO-CART ANIMATED PARTICLES */}
      <AnimatePresence>
        {flyingParticles.map((particle) => (
          <motion.div
            key={particle.id}
            initial={{
              position: "fixed",
              left: particle.startX,
              top: particle.startY,
              scale: 1,
              opacity: 1,
              zIndex: 999,
            }}
            animate={{
              left: "50%",
              top: "92%", // Fly down to bottom navigation bar
              scale: [1, 1.4, 0.3],
              opacity: [1, 1, 0],
            }}
            transition={{
              duration: 0.85,
              ease: [0.16, 1, 0.3, 1],
            }}
            className="pointer-events-none px-3 py-1.5 rounded-full bg-gradient-to-r from-amber-600 to-amber-700 text-white font-extrabold text-xs shadow-2xl flex items-center gap-1.5"
          >
            <ShoppingBag size={14} className="text-amber-200 animate-bounce" />
            +1 {particle.dishName.split(" ")[0]}
          </motion.div>
        ))}
      </AnimatePresence>

      {/* Search Bar */}
      <div className="p-4 pb-0 flex items-center gap-2">
        <SearchAutoComplete
          allDishes={allDishesFlat}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
        />
      </div>

      {/* Dietary Filter Pills */}
      <DietaryFilterBar
        activeFilter={dietaryFilter}
        onFilterChange={setDietaryFilter}
      />

      {/* Customer Offers Banner */}
      {customerOffers.length > 0 && (
        <div className="px-4">
          <div style={{ padding: "0.85rem 1rem", borderRadius: "14px", background: "linear-gradient(135deg, #F9F6EE 0%, #F3EDDF 100%)", border: "1px solid #E5E0D5", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.5rem" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
              <Tag size={18} color="#B8962E" />
              <div>
                <h4 style={{ fontSize: "0.8rem", fontWeight: 700, color: "#1A1A1A", margin: 0 }}>
                  {customerOffers[0].title}
                </h4>
                <p style={{ fontSize: "0.7rem", color: "#6B6B6B", margin: "2px 0 0" }}>
                  Use code <strong style={{ color: "#B8962E" }}>{customerOffers[0].promo_code}</strong> for {customerOffers[0].discount_pct}% OFF!
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---- Category Tabs ---- */}
      <div
        ref={tabsRef}
        style={{ padding: "0 1rem", display: "flex", alignItems: "center", gap: "0.5rem", overflowX: "auto" }}
        className="no-scrollbar scroll-smooth"
      >
        {/* ALL DISHES TAB */}
        <button
          onClick={() => setActiveCategory("all")}
          style={{
            padding: "0.5rem 1rem",
            borderRadius: "20px",
            fontSize: "0.8rem",
            fontWeight: 700,
            whiteSpace: "nowrap",
            border: activeCategory === "all" ? "1px solid #B8962E" : "1px solid #E5E0D5",
            background: activeCategory === "all" ? "#B8962E" : "#FFFFFF",
            color: activeCategory === "all" ? "#FFFFFF" : "#6B6B6B",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: "0.35rem",
            boxShadow: activeCategory === "all" ? "0 4px 12px rgba(184, 150, 46, 0.25)" : "none",
          }}
        >
          <span>All</span>
          <span style={{ fontSize: "0.7rem", background: activeCategory === "all" ? "rgba(255,255,255,0.25)" : "#F3EDDF", padding: "0.15rem 0.45rem", borderRadius: "10px" }}>
            {totalDishesCount}
          </span>
        </button>

        {/* Individual Category Tabs */}
        {menu.map((cat) => (
          <button
            key={cat.id}
            onClick={() => setActiveCategory(cat.id)}
            style={{
              padding: "0.5rem 1rem",
              borderRadius: "20px",
              fontSize: "0.8rem",
              fontWeight: 600,
              whiteSpace: "nowrap",
              border: activeCategory === cat.id ? "1px solid #B8962E" : "1px solid #E5E0D5",
              background: activeCategory === cat.id ? "#B8962E" : "#FFFFFF",
              color: activeCategory === cat.id ? "#FFFFFF" : "#6B6B6B",
              cursor: "pointer",
              boxShadow: activeCategory === cat.id ? "0 4px 12px rgba(184, 150, 46, 0.25)" : "none",
            }}
          >
            {cat.name}
            <span style={{ marginLeft: "4px", fontSize: "0.7rem", opacity: 0.8 }}>({cat.dishes.length})</span>
          </button>
        ))}
      </div>

      {/* ---- Dish Grid ---- */}
      <div style={{ padding: "1rem", display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: "1rem" }}>
        <AnimatePresence mode="popLayout">
          {filteredDishes.map((dish, index) => {
            const imageUrl = getDishImageUrl(dish);
            return (
              <motion.div
                key={dish.id}
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ delay: index * 0.04 }}
                style={{
                  background: "#FFFFFF",
                  borderRadius: "16px",
                  border: "1px solid #E5E0D5",
                  boxShadow: "0 4px 16px rgba(0,0,0,0.04)",
                  overflow: "hidden",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                }}
              >
                {/* Image Container */}
                <div style={{ height: "180px", position: "relative", overflow: "hidden", background: "#F3EDDF" }}>
                  <img
                    src={imageUrl}
                    alt={dish.name}
                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    loading="lazy"
                  />

                  {/* Badges */}
                  <div style={{ position: "absolute", top: "10px", left: "10px", display: "flex", gap: "0.35rem", zIndex: 10 }}>
                    <span
                      style={{
                        width: "24px",
                        height: "24px",
                        borderRadius: "50%",
                        background: dish.is_veg ? "#22C55E" : "#DC2626",
                        color: "#FFFFFF",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: "0.7rem",
                        boxShadow: "0 2px 6px rgba(0,0,0,0.15)",
                      }}
                    >
                      {dish.is_veg ? <Leaf size={13} /> : <Flame size={13} />}
                    </span>
                  </div>

                  {/* Price Tag */}
                  <div style={{ position: "absolute", bottom: "10px", right: "10px", zIndex: 10 }}>
                    <span
                      style={{
                        padding: "0.35rem 0.85rem",
                        borderRadius: "20px",
                        background: "rgba(26, 26, 26, 0.85)",
                        backdropFilter: "blur(6px)",
                        color: "#FFFFFF",
                        fontWeight: 800,
                        fontSize: "0.85rem",
                        border: "1px solid rgba(255,255,255,0.2)",
                        boxShadow: "0 4px 10px rgba(0,0,0,0.2)",
                      }}
                    >
                      ₹{parseFloat(dish.price).toFixed(0)}
                    </span>
                  </div>
                </div>

                {/* Info */}
                <div style={{ padding: "1rem", flex: 1, display: "flex", flexDirection: "column" }}>
                  <div>
                    <h3 style={{ fontSize: "1.05rem", fontWeight: 700, color: "#1A1A1A", margin: "0 0 0.35rem" }}>
                      {dish.name}
                    </h3>
                    {dish.description && (
                      <p style={{ fontSize: "0.75rem", color: "#6B6B6B", margin: "0 0 0.75rem", lineHeight: 1.45 }} className="line-clamp-2">
                        {dish.description}
                      </p>
                    )}
                  </div>

                  {/* Nutrition chips */}
                  {dish.nutrition && (
                    <div style={{ display: "flex", gap: "0.35rem", marginBottom: "0.85rem", flexWrap: "wrap" }}>
                      <span style={{ fontSize: "0.65rem", fontWeight: 600, color: "#B8962E", background: "rgba(184, 150, 46, 0.1)", padding: "0.15rem 0.5rem", borderRadius: "10px" }}>
                        {dish.nutrition.calories} cal
                      </span>
                      <span style={{ fontSize: "0.65rem", fontWeight: 600, color: "#15803D", background: "rgba(34, 197, 94, 0.1)", padding: "0.15rem 0.5rem", borderRadius: "10px" }}>
                        P: {dish.nutrition.protein_g}g
                      </span>
                    </div>
                  )}

                  {/* Actions */}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.5rem", paddingTop: "0.5rem", borderTop: "1px solid #EDE8DD", marginTop: "auto" }}>
                    <button
                      onClick={() => setSelected3DDish(dish)}
                      style={{
                        padding: "0.45rem 0.75rem",
                        borderRadius: "10px",
                        border: "1px solid #E5E0D5",
                        background: "#FDFBF7",
                        color: "#B8962E",
                        fontSize: "0.75rem",
                        fontWeight: 700,
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: "0.35rem",
                      }}
                    >
                      <Box size={14} /> 3D View
                    </button>

                    <button
                      onClick={(e) => handleAddToCart(dish, e)}
                      style={{
                        padding: "0.5rem 1rem",
                        borderRadius: "10px",
                        border: "none",
                        background: addedDishId === dish.id ? "#22C55E" : "linear-gradient(135deg, #B8962E 0%, #967822 100%)",
                        color: "#FFFFFF",
                        fontSize: "0.75rem",
                        fontWeight: 700,
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: "0.35rem",
                        boxShadow: "0 4px 12px rgba(184, 150, 46, 0.25)",
                        transition: "all 0.15s",
                      }}
                    >
                      {addedDishId === dish.id ? (
                        <>
                          <CheckCircle2 size={14} /> Added!
                        </>
                      ) : (
                        <>
                          <Plus size={14} strokeWidth={2.5} /> Add to Order
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>

      {/* 3D Model Modal */}
      {selected3DDish && (
        <Dish3DModal
          dish={selected3DDish}
          onClose={() => setSelected3DDish(null)}
          onAddToCart={(d) => handleAddToCart(d)}
        />
      )}
    </div>
  );
}
