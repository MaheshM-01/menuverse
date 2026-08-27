/**
 * DietaryFilterBar — One-tap dietary filter pills for menu.
 * Uses existing is_veg, spice_level fields from Dish model.
 * ISOLATED COMPONENT — Does NOT modify MenuPage internals.
 */

import { motion } from "framer-motion";
import { Leaf, Flame, Wheat, Droplets, Sparkles } from "lucide-react";

export type DietaryFilter =
  | "all"
  | "veg"
  | "non-veg"
  | "spicy"
  | "mild"
  | "high-protein";

interface FilterOption {
  id: DietaryFilter;
  label: string;
  icon: React.ReactNode;
  activeColor: string;
  activeBg: string;
  activeBorder: string;
}

const FILTER_OPTIONS: FilterOption[] = [
  {
    id: "all",
    label: "All",
    icon: <Sparkles size={13} />,
    activeColor: "text-purple-300",
    activeBg: "bg-purple-500/20",
    activeBorder: "border-purple-500/40",
  },
  {
    id: "veg",
    label: "Veg",
    icon: <Leaf size={13} />,
    activeColor: "text-emerald-300",
    activeBg: "bg-emerald-500/20",
    activeBorder: "border-emerald-500/40",
  },
  {
    id: "non-veg",
    label: "Non-Veg",
    icon: <Flame size={13} />,
    activeColor: "text-red-300",
    activeBg: "bg-red-500/20",
    activeBorder: "border-red-500/40",
  },
  {
    id: "spicy",
    label: "Spicy 🔥",
    icon: <Flame size={13} />,
    activeColor: "text-orange-300",
    activeBg: "bg-orange-500/20",
    activeBorder: "border-orange-500/40",
  },
  {
    id: "mild",
    label: "Mild",
    icon: <Droplets size={13} />,
    activeColor: "text-cyan-300",
    activeBg: "bg-cyan-500/20",
    activeBorder: "border-cyan-500/40",
  },
  {
    id: "high-protein",
    label: "High Protein",
    icon: <Wheat size={13} />,
    activeColor: "text-amber-300",
    activeBg: "bg-amber-500/20",
    activeBorder: "border-amber-500/40",
  },
];

interface DietaryFilterBarProps {
  activeFilter: DietaryFilter;
  onFilterChange: (filter: DietaryFilter) => void;
}

export default function DietaryFilterBar({
  activeFilter,
  onFilterChange,
}: DietaryFilterBarProps) {
  return (
    <div className="px-4 flex items-center gap-2 overflow-x-auto no-scrollbar scroll-smooth">
      {FILTER_OPTIONS.map((opt) => {
        const isActive = activeFilter === opt.id;
        return (
          <motion.button
            key={opt.id}
            whileTap={{ scale: 0.93 }}
            onClick={() => onFilterChange(opt.id)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap transition-all cursor-pointer border ${
              isActive
                ? `${opt.activeBg} ${opt.activeColor} ${opt.activeBorder} shadow-md`
                : "bg-white/5 text-[var(--color-text-muted)] border-transparent hover:bg-white/10"
            }`}
          >
            {opt.icon}
            {opt.label}
          </motion.button>
        );
      })}
    </div>
  );
}

/**
 * Apply dietary filter to a list of dishes.
 * Pure function — no side effects.
 */
export function applyDietaryFilter<
  T extends {
    is_veg: boolean;
    spice_level?: number | null;
    nutrition?: { protein_g?: number | string } | null;
  },
>(dishes: T[], filter: DietaryFilter): T[] {
  switch (filter) {
    case "veg":
      return dishes.filter((d) => d.is_veg === true);
    case "non-veg":
      return dishes.filter((d) => d.is_veg === false);
    case "spicy":
      return dishes.filter((d) => (d.spice_level ?? 0) >= 3);
    case "mild":
      return dishes.filter((d) => (d.spice_level ?? 0) <= 2);
    case "high-protein":
      return dishes.filter(
        (d) => d.nutrition && parseFloat(String(d.nutrition.protein_g ?? 0)) >= 15
      );
    case "all":
    default:
      return dishes;
  }
}
