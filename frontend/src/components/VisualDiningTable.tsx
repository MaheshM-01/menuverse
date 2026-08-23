/**
 * Visual Dining Table Component — Consolidated Active Order Dishes & Symmetrical Tabletop Alignment
 * - Automatically consolidates items across multiple order batches (e.g. Batch 1 + Batch 2 re-orders)
 * - Combines quantities for duplicate dishes and preserves all distinct active items on the table
 * - Strict inner ring placement coordinates (42.5% to 57.5% X, 38.0% to 53.0% Y)
 * - Pure visual layout with Framer Motion spring animations
 */

import { useState, useMemo } from "react";
import { motion } from "framer-motion";
import { Flame } from "lucide-react";
import type { OrderItemTrack } from "../lib/types";

interface VisualDiningTableProps {
  items: OrderItemTrack[];
  orderStatus: string;
}

// Match dish name to high-res circular plate image
function getPlateImageUrl(name: string): string {
  const n = (name || "").toLowerCase();
  if (n.includes("lollipop")) {
    return "/assets/dishes/chicken_lollipop.png";
  }
  if (n.includes("biryani")) {
    return "/assets/dishes/chicken_biryani.png";
  }
  if (n.includes("chicken rice") || (n.includes("rice") && !n.includes("biryani"))) {
    return "/assets/dishes/chicken_rice.png";
  }
  if (n.includes("waffle")) {
    return "/assets/dishes/waffle.png";
  }
  if (n.includes("juice") || n.includes("drink")) {
    return "https://images.unsplash.com/photo-1613478223719-2ab802602423?w=300&auto=format&fit=crop&q=80";
  }
  if (n.includes("burger")) {
    return "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=300&auto=format&fit=crop&q=80";
  }
  if (n.includes("butter chicken") || n.includes("makhani") || n.includes("curry")) {
    return "https://images.unsplash.com/photo-1588166524941-3bf61a9c41db?w=300&auto=format&fit=crop&q=80";
  }
  if (n.includes("chicken 65") || n.includes("wings") || n.includes("fried chicken") || n.includes("65")) {
    return "https://images.unsplash.com/photo-1626082927389-6cd097cdc6ec?w=300&auto=format&fit=crop&q=80";
  }
  if (n.includes("paneer") || n.includes("tikka") || n.includes("tandoori")) {
    return "https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=300&auto=format&fit=crop&q=80";
  }
  if (n.includes("pizza")) {
    return "https://images.unsplash.com/photo-1513104890138-7c749659a591?w=300&auto=format&fit=crop&q=80";
  }
  if (n.includes("pasta")) {
    return "https://images.unsplash.com/photo-1621996346565-e3d5d6281274?w=300&auto=format&fit=crop&q=80";
  }
  if (n.includes("jamun") || n.includes("ice cream") || n.includes("dessert")) {
    return "https://images.unsplash.com/photo-1563805042-7684c019e1cb?w=300&auto=format&fit=crop&q=80";
  }
  return "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=300&auto=format&fit=crop&q=80";
}

// Symmetrical tabletop layout positions STRICTLY INSIDE the gold geometric inlay ring
function getBalancedSeatPositions(count: number): { left: string; top: string }[] {
  switch (count) {
    case 1:
      // 1 Dish -> Dead Center of inner tabletop
      return [{ left: "50.0%", top: "45.5%" }];
    case 2:
      // 2 Dishes -> Balanced Side-by-Side
      return [
        { left: "42.0%", top: "45.5%" },
        { left: "58.0%", top: "45.5%" },
      ];
    case 3:
      // 3 Dishes -> Symmetrical Triangle
      return [
        { left: "50.0%", top: "37.5%" }, // Top
        { left: "42.0%", top: "53.0%" }, // Bottom-Left
        { left: "58.0%", top: "53.0%" }, // Bottom-Right
      ];
    case 4:
      // 4 Dishes -> 4 Quadrants strictly inside gold ring
      return [
        { left: "42.5%", top: "38.0%" }, // Top-Left
        { left: "57.5%", top: "38.0%" }, // Top-Right
        { left: "42.5%", top: "53.0%" }, // Bottom-Left
        { left: "57.5%", top: "53.0%" }, // Bottom-Right
      ];
    case 5:
    default:
      // 5 Dishes -> 4 Quadrants + Center Platter
      return [
        { left: "42.5%", top: "38.0%" },
        { left: "57.5%", top: "38.0%" },
        { left: "42.5%", top: "53.0%" },
        { left: "57.5%", top: "53.0%" },
        { left: "50.0%", top: "45.5%" },
      ];
  }
}

export default function VisualDiningTable({ items, orderStatus }: VisualDiningTableProps) {
  const [shiftOffset, setShiftOffset] = useState(0);

  // Consolidate/Group duplicate dish items by name/id so re-ordered dishes combine quantities & keep all dishes visible!
  const consolidatedItems = useMemo(() => {
    if (!items || items.length === 0) return [];
    return items.reduce<OrderItemTrack[]>((acc, current) => {
      const nameKey = (current.dish_name || "").trim().toLowerCase();
      const existing = acc.find(
        (i) =>
          (i.dish_name && nameKey && i.dish_name.trim().toLowerCase() === nameKey) ||
          (i.dish_id && current.dish_id && i.dish_id === current.dish_id)
      );

      if (existing) {
        existing.quantity += current.quantity;
      } else {
        acc.push({ ...current });
      }
      return acc;
    }, []);
  }, [items]);

  if (consolidatedItems.length === 0) return null;

  const totalItems = Math.min(consolidatedItems.length, 5);
  const seatPositions = getBalancedSeatPositions(totalItems);

  const handleDishShift = () => {
    setShiftOffset((prev) => (prev + 1) % totalItems);
  };

  return (
    <div className="relative w-full max-w-sm sm:max-w-md mx-auto p-4 rounded-3xl overflow-hidden glass border border-purple-500/20 shadow-2xl flex items-center justify-center bg-gradient-to-b from-purple-950/20 via-slate-950/60 to-slate-950/90">
      {/* 🖼️ Table Wrapper Container for Absolute Anchor Fidelity */}
      <div className="relative w-[280px] sm:w-[320px] h-[210px] sm:h-[240px] flex items-center justify-center">
        {/* Pristine Background-Removed Luxury Table Image */}
        <img
          src="/assets/luxury_dining_table_clean.png"
          alt="Pristine Luxury Dining Table"
          className="w-full h-full object-contain filter drop-shadow-2xl select-none block"
        />

        {/* 🎯 INNER GOLD RING TABLETOP DISH OVERLAY */}
        {consolidatedItems.slice(0, totalItems).map((item, idx) => {
          const assignedSeatIndex = (idx + shiftOffset) % totalItems;
          const seat = seatPositions[assignedSeatIndex] || seatPositions[0];

          const dishImg = getPlateImageUrl(item.dish_name || "Dish");
          const isCooking = orderStatus === "COOKING";

          return (
            <motion.div
              key={item.id || item.dish_id || idx}
              animate={{
                left: seat.left,
                top: seat.top,
                zIndex: assignedSeatIndex === 4 ? 15 : 20,
              }}
              transition={{ type: "spring", stiffness: 200, damping: 22 }}
              onClick={handleDishShift}
              className="absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer group"
            >
              <div className="relative">
                {/* Cooking Steam Animation Effect */}
                {isCooking && (
                  <motion.div
                    animate={{ y: [-2, -7, -2], opacity: [0.4, 0.9, 0] }}
                    transition={{ repeat: Infinity, duration: 1.4, delay: idx * 0.2 }}
                    className="absolute -top-4 left-1/2 -translate-x-1/2 text-[8px] font-bold text-amber-300 pointer-events-none flex items-center gap-0.5"
                  >
                    <Flame size={8} className="text-amber-400 animate-bounce" />
                  </motion.div>
                )}

                {/* Compact Circular Food Plate Sitting Strictly Inside Gold Ring */}
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full border-[1.5px] border-amber-300/90 ring-1 ring-black/80 bg-slate-900 shadow-xl transition-transform duration-300 group-hover:scale-125 p-0.5">
                  <img
                    src={dishImg}
                    alt={item.dish_name || "Dish"}
                    className="w-full h-full object-cover rounded-full filter contrast-110 shadow-md pointer-events-none"
                  />
                </div>

                {/* Compact Quantity Badge */}
                <span className="absolute -bottom-1 -right-1 px-1.5 py-0.2 rounded-full bg-purple-600 border border-purple-300 text-white font-black text-[8px] shadow-md">
                  x{item.quantity}
                </span>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
