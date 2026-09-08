/**
 * Expo / Pass Display Page  Central Kitchen Expediter Monitor
 * Luxury Light Theme (Warm Ivory #FDFBF7, Card White #FFFFFF, Gold #B8962E)
 * Built for 24"-32" master displays at the kitchen plating pass.
 * Release 2: Multi-Language (EN/TA/HI) + Offline Sync Status Indicators.
 */

import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
  Layers,
  Clock,
  CheckCircle2,
  AlertCircle,
  BellRing,
  ArrowRight,
  Flame,
  ChefHat,
  Sparkles,
  Wifi,
  WifiOff,
  RefreshCw,
} from "lucide-react";
import kotOfflineStore, { SyncStatus } from "../../services/kot-offline-store";
import kotI18n, { LanguageCode } from "../../services/kot-i18n";

interface StationProgress {
  station: string;
  status: "READY" | "IN_PROGRESS" | "PENDING";
  items_count: number;
}

interface ExpoTableOrder {
  id: string;
  table_number: string;
  server: string;
  elapsed_min: number;
  is_vip: boolean;
  stations: StationProgress[];
  items_summary: string[];
}

const DEMO_EXPO_ORDERS: ExpoTableOrder[] = [
  {
    id: "exp-1",
    table_number: "04",
    server: "Emma",
    elapsed_min: 16,
    is_vip: true,
    stations: [
      { station: "Grill & Hot Line", status: "READY", items_count: 2 },
      { station: "Tandoor & Breads", status: "READY", items_count: 1 },
      { station: "Bar & Beverages", status: "READY", items_count: 2 },
    ],
    items_summary: ["Wagyu Ribeye x2", "Garlic Naan x2", "Pinot Noir x2"],
  },
  {
    id: "exp-2",
    table_number: "12",
    server: "James",
    elapsed_min: 11,
    is_vip: false,
    stations: [
      { station: "Grill & Hot Line", status: "IN_PROGRESS", items_count: 2 },
      { station: "Cold & Salad Bar", status: "READY", items_count: 1 },
      { station: "Bar & Beverages", status: "READY", items_count: 2 },
    ],
    items_summary: ["Caesar Salad", "Duck Confit x2", "Sparkling Water"],
  },
  {
    id: "exp-3",
    table_number: "08",
    server: "Sofia",
    elapsed_min: 6,
    is_vip: false,
    stations: [
      { station: "Grill & Hot Line", status: "PENDING", items_count: 1 },
      { station: "Tandoor & Breads", status: "IN_PROGRESS", items_count: 2 },
    ],
    items_summary: ["Paneer Tikka x2", "Mushroom Risotto"],
  },
];

export default function ExpoPassPage() {
  const [orders, setOrders] = useState<ExpoTableOrder[]>(DEMO_EXPO_ORDERS);
  const [currentLang, setCurrentLang] = useState<LanguageCode>(kotI18n.getLanguage());
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("online");
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(0);

  // Subscribe to i18n changes
  useEffect(() => {
    return kotI18n.subscribe((lang) => {
      setCurrentLang(lang);
    });
  }, []);

  // Subscribe to offline sync state
  useEffect(() => {
    const unsub = kotOfflineStore.onSyncStateChange((status, pending) => {
      setSyncStatus(status);
      setPendingSyncCount(pending);
    });
    return unsub;
  }, []);

  const handleServeTable = (id: string) => {
    kotOfflineStore.enqueueAction("expo", id, "bump", { action_source: "expo_pass" });
    setOrders((prev) => prev.filter((o) => o.id !== id));
  };

  return (
    <div className="min-h-screen bg-[#FDFBF7] text-[#1A1A1A] p-6 font-sans">
      {/* Top Header */}
      <header className="flex flex-wrap items-center justify-between pb-6 border-b border-[#E5E0D5] gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#B8962E] text-white flex items-center justify-center shadow-md">
            <ChefHat className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-2xl font-black tracking-tight text-[#1A1A1A]">
              {kotI18n.t("expo_title")}
            </h1>
            <p className="text-xs text-[#6B6B6B]">
              Master Table Synchronization  24" Central Plating Board
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Multi-Language Selector Toggle */}
          <div className="flex items-center bg-[#F7F3EB] border border-[#E5E0D5] rounded-lg p-0.5 text-xs font-bold">
            <button
              onClick={() => kotI18n.setLanguage("en")}
              className={`px-2 py-1 rounded-md transition-all ${
                currentLang === "en" ? "bg-white text-[#1A1A1A] shadow-xs" : "text-[#6B6B6B] hover:text-[#1A1A1A]"
              }`}
            >
              EN
            </button>
            <button
              onClick={() => kotI18n.setLanguage("ta")}
              className={`px-2 py-1 rounded-md transition-all ${
                currentLang === "ta" ? "bg-white text-[#B8962E] shadow-xs" : "text-[#6B6B6B] hover:text-[#1A1A1A]"
              }`}
            >
              தமிழ்
            </button>
            <button
              onClick={() => kotI18n.setLanguage("hi")}
              className={`px-2 py-1 rounded-md transition-all ${
                currentLang === "hi" ? "bg-white text-[#B8962E] shadow-xs" : "text-[#6B6B6B] hover:text-[#1A1A1A]"
              }`}
            >
              हिन्दी
            </button>
          </div>

          {/* Offline Sync State Pill */}
          <div
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
              syncStatus === "offline"
                ? "bg-[#FEF3C7] text-[#D97706] border-[#F59E0B]/40"
                : syncStatus === "syncing"
                ? "bg-amber-50 text-[#B8962E] border-[#B8962E]/30 animate-pulse"
                : "bg-[#059669]/10 text-[#059669] border-[#059669]/30"
            }`}
          >
            {syncStatus === "offline" ? (
              <>
                <WifiOff className="w-3.5 h-3.5 text-[#D97706]" />
                <span>{kotI18n.t("status_offline")} ({pendingSyncCount})</span>
              </>
            ) : syncStatus === "syncing" ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#B8962E]" />
                <span>{kotI18n.t("status_syncing")}</span>
              </>
            ) : (
              <>
                <Wifi className="w-3.5 h-3.5 text-[#059669]" />
                <span>{kotI18n.t("status_online")}</span>
              </>
            )}
          </div>

          <div className="px-4 py-2 rounded-xl bg-white border border-[#E5E0D5] text-xs font-bold text-[#1A1A1A] shadow-xs">
            {kotI18n.t("active_tickets")}: <span className="text-[#B8962E]">{orders.length}</span>
          </div>
        </div>
      </header>

      {/* Grid of Tables */}
      <main className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {orders.map((tableOrder) => {
          const isAllReady = tableOrder.stations.every((s) => s.status === "READY");

          return (
            <motion.div
              key={tableOrder.id}
              layout
              className={`bg-white rounded-2xl border-2 p-5 flex flex-col justify-between shadow-xs transition-all ${
                isAllReady
                  ? "border-[#059669] ring-4 ring-[#059669]/10 bg-emerald-50/10"
                  : "border-[#E5E0D5]"
              }`}
            >
              <div>
                {/* Header */}
                <div className="flex items-center justify-between pb-3 border-b border-[#F7F3EB]">
                  <div className="flex items-center gap-2">
                    <span className="text-3xl font-black text-[#1A1A1A]">
                      {kotI18n.t("table")} {tableOrder.table_number}
                    </span>
                    {tableOrder.is_vip && (
                      <span className="px-2 py-0.5 text-xs font-bold bg-[#B8962E]/10 text-[#B8962E] rounded border border-[#B8962E]/30">
                        {kotI18n.t("priority_vip")}
                      </span>
                    )}
                  </div>

                  <div
                    className={`px-3 py-1 rounded-lg text-xs font-mono font-bold ${
                      tableOrder.elapsed_min > 15
                        ? "bg-[#DC2626] text-white"
                        : "bg-[#F7F3EB] text-[#1A1A1A]"
                    }`}
                  >
                    {tableOrder.elapsed_min} {kotI18n.t("mins")} {kotI18n.t("elapsed")}
                  </div>
                </div>

                {/* Server info */}
                <p className="text-xs text-[#6B6B6B] mt-2">Server: {tableOrder.server}</p>

                {/* Multi-Station Synchronization Progress */}
                <div className="mt-4 flex flex-col gap-2">
                  <h4 className="text-xs font-bold text-[#1A1A1A] uppercase tracking-wider">
                    Station Plating Readiness
                  </h4>
                  {tableOrder.stations.map((st, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#FDFBF7] border border-[#E5E0D5]"
                    >
                      <span className="text-xs font-bold text-[#1A1A1A]">{kotI18n.getStationName(st.station)}</span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          st.status === "READY"
                            ? "bg-[#059669] text-white"
                            : st.status === "IN_PROGRESS"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-[#E5E0D5] text-[#6B6B6B]"
                        }`}
                      >
                        {st.status === "READY"
                          ? `${kotI18n.t("status_ready")} `
                          : st.status === "IN_PROGRESS"
                          ? `${kotI18n.t("status_in_progress")} `
                          : `${kotI18n.t("status_queued")} `}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Items Summary */}
                <div className="mt-4 pt-3 border-t border-[#F7F3EB]">
                  <p className="text-[11px] text-[#6B6B6B]">
                    {tableOrder.items_summary.join("  ")}
                  </p>
                </div>
              </div>

              {/* Action Button */}
              <div className="mt-5 pt-3 border-t border-[#F7F3EB]">
                {isAllReady ? (
                  <button
                    onClick={() => handleServeTable(tableOrder.id)}
                    className="w-full py-3 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold shadow-md active:scale-95 transition-all flex items-center justify-center gap-2 animate-bounce"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>ALL STATIONS READY  DISPATCH / SERVE</span>
                  </button>
                ) : (
                  <div className="w-full py-2.5 rounded-xl bg-[#F7F3EB] text-[#6B6B6B] text-center text-xs font-semibold">
                     Waiting for remaining stations to finish...
                  </div>
                )}
              </div>
            </motion.div>
          );
        })}
      </main>
    </div>
  );
}
