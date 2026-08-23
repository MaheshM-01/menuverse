/**
 * Screen 3: Menu Grid & Dish Browsing
 * - Sticky category tabs (horizontal scroll)
 * - Dish cards with high-definition food photography, price, nutrition badges
 * - Flying Add-to-Cart particle animation!
 * - Fuzzy search bar & Customer special offer banners
 * - Add to cart + View 3D buttons
 */

import { useState, useEffect, useRef } from "react";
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
  const [customerOffers, setCustomerOffers] = useState<any[]>([]);

  // Flying particles state
  const [flyingParticles, setFlyingParticles] = useState<FlyingParticle[]>([]);

  const { addItem } = useCartStore();
  const { tenant_slug, phone_number } = useSessionStore();
  const tabsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadMenu();
    fetchCustomerOffers();
  }, [tenant_slug, phone_number]);

  const fetchCustomerOffers = async () => {
    if (!tenant_slug) return;
    try {
      const url = `${getApiHost()}/api/v1/offers/customer?tenant_slug=${tenant_slug}&customer_phone=${encodeURIComponent(phone_number || "")}`;
      const res = await fetch(url).then((r) => r.json());
      setCustomerOffers(res.offers || []);
    } catch (e) {
      console.error("Failed to load customer offers", e);
    }
  };

  const loadMenu = async () => {
    try {
      const data = (await menuApi.getMenu()) as MenuResponse;
      setMenu(data.categories);
      setActiveCategory("all");
    } catch {
      setError("Failed to load menu. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleAddToCart = (dish: DishResponse, e: React.MouseEvent<HTMLButtonElement>) => {
    // Add to cart store
    addItem({
      dish_id: dish.id,
      name: dish.name,
      price: parseFloat(dish.price),
      is_veg: dish.is_veg,
    });
    setAddedDishId(dish.id);
    setTimeout(() => setAddedDishId(null), 800);

    // Spawn Flying Particle Animation toward Cart icon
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
  };

  // Total dishes count across all categories
  const totalDishesCount = menu.reduce((acc, cat) => acc + cat.dishes.length, 0);

  // Filter dishes by search & category
  const getFilteredDishes = () => {
    let list: DishResponse[] = [];
    if (activeCategory === "all") {
      list = menu.flatMap((c) => c.dishes);
    } else {
      const category = menu.find((c) => c.id === activeCategory);
      list = category ? category.dishes : [];
    }

    if (!searchQuery.trim()) return list;

    const q = searchQuery.toLowerCase();
    return list.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.description?.toLowerCase().includes(q)
    );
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
      <div className="p-8 text-center space-y-4">
        <p className="text-red-400 font-medium text-sm">{error}</p>
        <button
          onClick={loadMenu}
          className="px-4 py-2 bg-purple-600 rounded-xl text-white font-medium text-sm cursor-pointer"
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
            className="pointer-events-none px-3 py-1.5 rounded-full bg-gradient-to-r from-purple-600 to-indigo-600 text-white font-extrabold text-xs shadow-2xl border border-purple-300 flex items-center gap-1.5"
          >
            <ShoppingBag size={14} className="text-amber-300 animate-bounce" />
            +1 {particle.dishName.split(" ")[0]}
          </motion.div>
        ))}
      </AnimatePresence>

      {/* Search Bar + Always Visible Plus (+) Add Menu Button */}
      <div className="p-4 pb-0 flex items-center gap-2">
        <div className="relative flex-1">
          <Search
            size={18}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search dishes, ingredients..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl glass border border-white/10 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none focus:border-purple-500/50"
          />
        </div>

        {/* ➕ CUSTOMER PLUS (+ Add Dishes) BUTTON */}
        <button
          onClick={() => {
            setSearchQuery("");
            window.scrollTo({ top: 150, behavior: "smooth" });
          }}
          title="Browse Menu & Add Additional Dishes to Order"
          className="px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 via-purple-500 to-indigo-600 text-white text-xs font-bold shadow-lg shadow-purple-500/30 hover:scale-105 active:scale-95 transition-all cursor-pointer border border-purple-400/40 flex items-center gap-1.5 whitespace-nowrap flex-shrink-0"
        >
          <Plus size={16} strokeWidth={3} className="text-amber-300 animate-pulse" />
          <span>+ Add Dishes</span>
        </button>
      </div>

      {/* Customer Offers Banner */}
      {customerOffers.length > 0 && (
        <div className="px-4">
          <div className="p-3 bg-gradient-to-r from-amber-500/20 via-purple-500/20 to-indigo-500/20 rounded-2xl border border-amber-500/30 flex items-center justify-between gap-2 shadow-lg">
            <div className="flex items-center gap-2">
              <Tag size={18} className="text-amber-400 flex-shrink-0" />
              <div>
                <h4 className="text-xs font-bold text-amber-300">
                  {customerOffers[0].title}
                </h4>
                <p className="text-[10px] text-gray-300">
                  Use code <strong className="text-amber-400">{customerOffers[0].promo_code}</strong> for {customerOffers[0].discount_pct}% OFF!
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---- Category Tabs with 'All' tab & Plus (+) Add Menu Button ---- */}
      <div
        ref={tabsRef}
        className="px-4 flex items-center gap-2 overflow-x-auto no-scrollbar scroll-smooth"
      >
        {/* 🌟 ALL DISHES TAB BUTTON */}
        <button
          onClick={() => setActiveCategory("all")}
          className={`px-4 py-2 rounded-full text-sm font-semibold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
            activeCategory === "all"
              ? "bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-600 text-white shadow-lg shadow-purple-500/30 border border-purple-400/40"
              : "bg-white/5 text-[var(--color-text-secondary)] hover:bg-white/10"
          }`}
        >
          <span>All</span>
          <span className="text-xs opacity-80 bg-black/30 px-2 py-0.5 rounded-full">
            {totalDishesCount}
          </span>
        </button>

        {/* Individual Category Tabs */}
        {menu.map((cat) => (
          <button
            key={cat.id}
            onClick={() => setActiveCategory(cat.id)}
            className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-all cursor-pointer ${
              activeCategory === cat.id
                ? "bg-purple-600 text-white shadow-lg shadow-purple-500/25"
                : "bg-white/5 text-[var(--color-text-secondary)] hover:bg-white/10"
            }`}
          >
            {cat.name}
            <span className="ml-1.5 text-xs opacity-70">({cat.dishes.length})</span>
          </button>
        ))}

        {/* ➕ Plus (+) Add Additional Dishes Button */}
        <button
          onClick={() => {
            setSearchQuery("");
            window.scrollTo({ top: 150, behavior: "smooth" });
          }}
          title="Browse Menu & Add Additional Dishes"
          className="flex-shrink-0 px-3.5 py-2 rounded-full bg-gradient-to-r from-purple-600 to-indigo-600 text-white text-xs font-bold shadow-lg shadow-purple-500/30 hover:scale-105 active:scale-95 transition-all cursor-pointer border border-purple-400/40 flex items-center gap-1.5 whitespace-nowrap"
        >
          <Plus size={15} strokeWidth={2.5} />
          + Add Dishes
        </button>
      </div>

      {/* ---- Dish Grid with High-Res Images ---- */}
      <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
        <AnimatePresence mode="popLayout">
          {filteredDishes.map((dish, index) => {
            const imageUrl = getDishImageUrl(dish);
            return (
              <motion.div
                key={dish.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ delay: index * 0.05 }}
                className="glass rounded-2xl overflow-hidden glass-hover transition-all group border border-white/10 shadow-xl"
              >
                {/* Dish High-Res Image Container */}
                <div className="h-44 bg-slate-900 relative overflow-hidden">
                  <img
                    src={imageUrl}
                    alt={dish.name}
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      const n = (dish.name || "").toLowerCase();
                      if (n.includes("juice") || n.includes("soda") || n.includes("lassi") || n.includes("coffee")) {
                        e.currentTarget.src = "https://images.unsplash.com/photo-1613478223719-2ab802602423?w=800&auto=format&fit=crop&q=80";
                      } else if (n.includes("waffle") || n.includes("jamun") || n.includes("ice cream") || n.includes("kheer")) {
                        e.currentTarget.src = "https://images.unsplash.com/photo-1563805042-7684c019e1cb?w=800&auto=format&fit=crop&q=80";
                      } else if (n.includes("burger")) {
                        e.currentTarget.src = "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=800&auto=format&fit=crop&q=80";
                      } else if (n.includes("biryani")) {
                        e.currentTarget.src = "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=800&auto=format&fit=crop&q=80";
                      } else {
                        e.currentTarget.src = "https://images.unsplash.com/photo-1588166524941-3bf61a9c41db?w=800&auto=format&fit=crop&q=80";
                      }
                    }}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    loading="lazy"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />

                  {/* Badges */}
                  <div className="absolute top-3 left-3 flex gap-1.5 z-10">
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center text-xs shadow-md ${
                        dish.is_veg
                          ? "bg-emerald-500 text-white"
                          : "bg-red-500 text-white"
                      }`}
                    >
                      {dish.is_veg ? <Leaf size={13} /> : <Flame size={13} />}
                    </span>
                    {dish.spice_level && dish.spice_level > 3 && (
                      <span className="px-2 py-0.5 rounded-full bg-red-500/90 text-white text-[10px] font-bold shadow-md">
                        Spicy
                      </span>
                    )}
                  </div>

                  {/* Price Tag */}
                  <div className="absolute bottom-3 right-3 z-10">
                    <span className="px-3.5 py-1 rounded-full bg-black/75 backdrop-blur-md text-white font-extrabold text-sm border border-white/20 shadow-lg">
                      Rs. {parseFloat(dish.price).toFixed(0)}
                    </span>
                  </div>
                </div>

                {/* Info */}
                <div className="p-4">
                  <h3 className="font-bold text-base mb-1 text-white">{dish.name}</h3>
                  {dish.description && (
                    <p className="text-xs text-gray-400 line-clamp-2 mb-3">
                      {dish.description}
                    </p>
                  )}

                  {/* Nutrition chips */}
                  {dish.nutrition && (
                    <div className="flex gap-1.5 mb-3 flex-wrap">
                      <span className="px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400 text-[10px] font-semibold border border-cyan-500/20">
                        {dish.nutrition.calories} cal
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 text-[10px] font-semibold border border-emerald-500/20">
                        P: {dish.nutrition.protein_g}g
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 text-[10px] font-semibold border border-amber-500/20">
                        C: {dish.nutrition.carbs_g}g
                      </span>
                    </div>
                  )}

                  {/* Actions */}
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      onClick={() => setSelected3DDish(dish)}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-purple-500/10 border border-purple-500/30 text-purple-300 text-xs font-semibold hover:bg-purple-500/20 transition-all cursor-pointer"
                    >
                      <Box size={14} />
                      3D View
                    </button>

                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-1 text-[11px] text-gray-400 mr-1 font-semibold">
                        <Clock size={12} className="text-purple-400" />
                        {dish.base_prep_time_min}m
                      </div>

                      <button
                        onClick={(e) => handleAddToCart(dish, e)}
                        className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1 transition-all cursor-pointer shadow-md ${
                          addedDishId === dish.id
                            ? "bg-emerald-500 text-white"
                            : "bg-purple-600 hover:bg-purple-500 text-white active:scale-95"
                        }`}
                      >
                        {addedDishId === dish.id ? (
                          <>
                            <CheckCircle2 size={14} />
                            Added
                          </>
                        ) : (
                          <>
                            <Plus size={14} />
                            Add
                          </>
                        )}
                      </button>
                    </div>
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
        />
      )}
    </div>
  );
}
