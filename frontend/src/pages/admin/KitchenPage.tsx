/**
 * Kitchen Intelligence & Operations Page  L'Architecture Light Theme
 * Integrates:
 * - Feature 1: Neural KDS Executive (KDS Core v4.7 with VIP DNA, Cross-Contam Sentinel & Station RT-Load Matrix)
 * - Feature 2: Expo Master Plating Pass (24" Master Display Synchronization)
 * - Feature 3: Classic Line Prep Monitor (Compact Orders Table)
 */

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Flame,
  ChefHat,
  ShieldAlert,
  Clock,
  Search,
  CheckSquare,
  Square,
  AlertTriangle,
  Layers,
  ExternalLink,
  Sparkles,
  Maximize2,
  Tv,
} from "lucide-react";
import KDSStationPage from "./KDSStationPage";
import ExpoPassPage from "./ExpoPassPage";

interface KitchenProps {
  theme?: "gold" | "emerald";
}

interface KitchenOrder {
  id: string;
  table: string;
  timer: string;
  isUrgent: boolean;
  isVip: boolean;
  server: string;
  items: { name: string; mod?: string; done: boolean; allergy?: string }[];
}

const mockOrders: KitchenOrder[] = [
  {
    id: "o1",
    table: "04",
    timer: "28:45",
    isUrgent: true,
    isVip: true,
    server: "Emma",
    items: [
      { name: "Wagyu Ribeye, Medium Rare", mod: "No Truffle Butter, Extra Asparagus", done: false },
      { name: "Lobster Thermidor", done: false },
    ],
  },
  {
    id: "o2",
    table: "12",
    timer: "14:20",
    isUrgent: false,
    isVip: false,
    server: "James",
    items: [
      { name: "Caesar Salad 2", done: true },
      { name: "Duck Confit", done: false },
    ],
  },
  {
    id: "o3",
    table: "07",
    timer: "05:10",
    isUrgent: false,
    isVip: false,
    server: "Sofia",
    items: [
      { name: "Mushroom Risotto", allergy: "Pine Nuts", done: false },
    ],
  },
  {
    id: "o4",
    table: "15",
    timer: "12:33",
    isUrgent: false,
    isVip: false,
    server: "Marcus",
    items: [
      { name: "Grilled Sea Bass", done: false },
      { name: "Tiramisu", done: true },
    ],
  },
];

export default function KitchenPage({ theme = "gold" }: KitchenProps) {
  const [viewMode, setViewMode] = useState<"kds" | "expo" | "classic">("kds");
  const [orders, setOrders] = useState<KitchenOrder[]>(mockOrders);
  const [filter, setFilter] = useState<"all" | "urgent" | "vip">("all");
  const [search, setSearch] = useState("");

  const accent = theme === "emerald" ? "#059669" : "#B8962E";
  const accentBg = theme === "emerald" ? "rgba(5,150,105,0.10)" : "rgba(184,150,46,0.10)";

  const T = {
    bg: "#FDFBF7",
    cardBg: "#FFFFFF",
    gold: accent,
    goldLight: accent,
    goldBg: accentBg,
    textPrimary: "#1A1A1A",
    textSecondary: "#6B6B6B",
    textMuted: "#9E9E9E",
    border: "#E5E0D5",
    success: "#22C55E",
    danger: "#DC2626",
  };

  const toggleItem = (orderId: string, itemIdx: number) => {
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              items: o.items.map((it, idx) => (idx === itemIdx ? { ...it, done: !it.done } : it)),
            }
          : o
      )
    );
  };

  const bumpOrder = (orderId: string) => {
    setOrders((prev) => prev.filter((o) => o.id !== orderId));
  };

  const filteredOrders = orders.filter((o) => {
    if (filter === "urgent" && !o.isUrgent) return false;
    if (filter === "vip" && !o.isVip) return false;
    if (search && !o.table.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  return (
    <div className="flex flex-col min-h-full bg-[#FDFBF7] text-[#1A1A1A] font-sans -m-6">
      {/* ========================================================================= */}
      {/* KITCHEN TOP EXECUTIVE FEATURE SWITCHER BAR */}
      {/* ========================================================================= */}
      <div className="bg-white border-b border-[#E5E0D5] px-6 py-3.5 flex flex-wrap items-center justify-between gap-4 sticky top-0 z-40 shadow-2xs">
        {/* Left: Mode Title & Features Tabs */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#B8962E] to-[#8C6D1F] flex items-center justify-center text-white font-bold shadow-xs">
              <ChefHat className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-sm font-bold tracking-tight text-[#1A1A1A] leading-tight">
                Kitchen Operations
              </h2>
              <p className="text-[10px] text-[#6B6B6B]">L'Architecture Neural Suite</p>
            </div>
          </div>

          <div className="h-6 w-px bg-[#E5E0D5] hidden md:block" />

          {/* Feature Selector Buttons */}
          <div className="flex items-center gap-1.5 p-1 bg-[#F7F3EB] rounded-xl border border-[#E5E0D5]">
            <button
              onClick={() => setViewMode("kds")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                viewMode === "kds"
                  ? "bg-[#B8962E] text-white shadow-xs"
                  : "text-[#6B6B6B] hover:text-[#1A1A1A]"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>⚡ Neural KDS Executive (v4.7)</span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#059669] animate-pulse" />
            </button>

            <button
              onClick={() => setViewMode("expo")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                viewMode === "expo"
                  ? "bg-[#059669] text-white shadow-xs"
                  : "text-[#6B6B6B] hover:text-[#1A1A1A]"
              }`}
            >
              <Tv className="w-3.5 h-3.5" />
              <span>🍽️ Expo Plating Pass</span>
            </button>

            <button
              onClick={() => setViewMode("classic")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                viewMode === "classic"
                  ? "bg-white text-[#1A1A1A] shadow-xs border border-[#E5E0D5]"
                  : "text-[#6B6B6B] hover:text-[#1A1A1A]"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>📋 Classic Line Tickets ({orders.length})</span>
            </button>
          </div>
        </div>

        {/* Right: Standalone Fullscreen Link */}
        <div className="flex items-center gap-2">
          <a
            href="/admin/kds"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#FDFBF7] text-[#B8962E] border border-[#B8962E]/30 hover:bg-[#B8962E]/10 transition-colors shadow-2xs"
            title="Open Dedicated Fullscreen KDS on Tablet"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>Dedicated Tablet Window</span>
          </a>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* DYNAMIC VIEW CONTAINER */}
      {/* ========================================================================= */}
      <div className="flex-1">
        {viewMode === "kds" && (
          <div className="w-full">
            <KDSStationPage />
          </div>
        )}

        {viewMode === "expo" && (
          <div className="w-full">
            <ExpoPassPage />
          </div>
        )}

        {viewMode === "classic" && (
          <div className="p-6">
            {/* Sub-header Filter for Classic Line */}
            <div className="flex items-center justify-between pb-4 border-b border-[#E5E0D5] gap-4">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setFilter("all")}
                  className={`px-3 py-1 rounded-lg text-xs font-bold ${
                    filter === "all" ? "bg-[#B8962E] text-white" : "bg-white border border-[#E5E0D5] text-[#6B6B6B]"
                  }`}
                >
                  All ({orders.length})
                </button>
                <button
                  onClick={() => setFilter("urgent")}
                  className={`px-3 py-1 rounded-lg text-xs font-bold ${
                    filter === "urgent" ? "bg-[#DC2626] text-white" : "bg-white border border-[#E5E0D5] text-[#6B6B6B]"
                  }`}
                >
                  Urgent ({orders.filter((o) => o.isUrgent).length})
                </button>
                <button
                  onClick={() => setFilter("vip")}
                  className={`px-3 py-1 rounded-lg text-xs font-bold ${
                    filter === "vip" ? "bg-[#B8962E] text-white" : "bg-white border border-[#E5E0D5] text-[#6B6B6B]"
                  }`}
                >
                  VIP ({orders.filter((o) => o.isVip).length})
                </button>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#9E9E9E]" />
                <input
                  type="text"
                  placeholder="Search table..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-8 pr-3 py-1 text-xs bg-white border border-[#E5E0D5] rounded-lg focus:outline-none focus:ring-1 focus:ring-[#B8962E] w-40"
                />
              </div>
            </div>

            {/* Classic Orders Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 mt-5">
              {filteredOrders.map((order) => (
                <div
                  key={order.id}
                  className={`bg-white rounded-2xl border-2 p-4 flex flex-col justify-between shadow-xs ${
                    order.isUrgent ? "border-[#DC2626]" : "border-[#E5E0D5]"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between pb-3 border-b border-[#F7F3EB]">
                      <span className="text-xl font-black text-[#1A1A1A]">Table {order.table}</span>
                      <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-[#F7F3EB] text-[#1A1A1A]">
                        ⏱ {order.timer}
                      </span>
                    </div>

                    <div className="mt-3 flex flex-col gap-2">
                      {order.items.map((it, idx) => (
                        <div
                          key={idx}
                          onClick={() => toggleItem(order.id, idx)}
                          className="flex items-start gap-2 cursor-pointer p-2 rounded-lg hover:bg-[#FDFBF7]"
                        >
                          {it.done ? (
                            <CheckSquare className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" />
                          ) : (
                            <Square className="w-4 h-4 text-[#9E9E9E] shrink-0 mt-0.5" />
                          )}
                          <div>
                            <div className={`text-xs font-bold ${it.done ? "line-through text-[#9E9E9E]" : "text-[#1A1A1A]"}`}>
                              {it.name}
                            </div>
                            {it.mod && <div className="text-[10px] text-[#B8962E]">{it.mod}</div>}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-[#F7F3EB]">
                    <button
                      onClick={() => bumpOrder(order.id)}
                      className="w-full py-2 rounded-xl text-xs font-bold bg-[#059669] text-white hover:bg-[#047857] shadow-xs"
                    >
                      BUMP TICKET
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
