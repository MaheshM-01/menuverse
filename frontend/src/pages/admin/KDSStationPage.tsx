/**
 * L'Architecture  Executive Kitchen Display System (KDS Core v4.7)
 * Neural Kitchen Intelligence & Plating Master Pass
 * Luxury Light Theme: Warm Ivory (#FDFBF7), Card White (#FFFFFF), Gold (#B8962E), Emerald (#059669), Crimson (#DC2626)
 * Features:
 * - Executive 6 KPI Telemetry Strip (Active KOTs, LSTM Prediction, Cross-Contam Sentinels, Predictive 86, Revenue/min, Waste Prevented)
 * - Guest DNA & Occasion Intelligence (Anniversary Dessert Pairing, Sommelier ML Matching)
 * - Cross-Contamination Sentinel (Allergen Autoclave Sterilization Lock)
 * - Computer Vision (CV) Automated Quality Inspection for Delivery
 * - Multi-Station Synchronous Pipeline (Degustation 9-Course Synchronous Pacing)
 * - Kitchen Station RT-Load Matrix (Grill, Hearth, Cold, Pass Load Rebalancing)
 * - Variance & Bottlenecks Curve, Sous-Chef Gamification Karma & HACCP ISO-22000 Digital Audit
 * - Voice-Activated Kitchen Command Strip & Emergency Kitchen Pause
 * - Offline Resilience Store (IndexedDB) & Multi-Language (EN/TA/HI) Engine
 */

import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Flame,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  RefreshCw,
  Search,
  Layers,
  ChevronRight,
  Sparkles,
  ShieldAlert,
  ArrowRightLeft,
  XCircle,
  Eye,
  Globe,
  Camera,
  Activity,
  Award,
  Thermometer,
  Mic,
  Radio,
  Sliders,
  BellRing,
  RotateCcw,
  Zap,
  TrendingUp,
  Wine,
  Gift,
  HeartHandshake,
} from "lucide-react";
import kotOfflineStore, { SyncStatus } from "../../services/kot-offline-store";
import kotI18n, { LanguageCode } from "../../services/kot-i18n";

// --- Types ---
export interface KOTItem {
  id: string;
  name: string;
  qty: number;
  modifiers?: string[];
  notes?: string;
  status: "PENDING" | "IN_PROGRESS" | "READY";
  allergy?: string;
  sommelier_pairing?: string;
  is_gift?: boolean;
}

export interface KOTTicket {
  id: string;
  order_id: string;
  ticket_number: number;
  table_number: string;
  dining_mode: "VIP_DINE_IN" | "HAUTE_DELIVERY" | "DEGUSTATION_PRIVATE";
  guest_dna?: {
    name: string;
    visit_count: number;
    occasion?: string;
    preference_tags?: string[];
  };
  occasion_banner?: string;
  cross_contam_alert?: {
    station_history: string;
    required_action: string;
    is_sterilized: boolean;
  };
  cv_inspection?: {
    match_pct: number;
    dish_preview: string;
    weight_tolerance: string;
    garnish_status: string;
    seal_number: string;
  };
  delivery_info?: {
    courier_eta: string;
    compartment_temp: string;
    packaging_seal: string;
  };
  multi_station_sync?: {
    window_remaining: string;
    stations: Array<{
      name: string;
      dish: string;
      status: "READY" | "IN_PROGRESS" | "COOKING";
      time_rem: string;
      color: string;
    }>;
    haccp_temperature: string;
  };
  status: "PENDING" | "IN_PROGRESS" | "READY";
  lstm_target_mins: number;
  ai_accelerated_mins: number;
  elapsed_seconds: number;
  items: KOTItem[];
  app_sync_status?: string;
}

export default function KDSStationPage() {
  const [selectedStation, setSelectedStation] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [isAudioEnabled, setIsAudioEnabled] = useState<boolean>(true);
  const [show86Drawer, setShow86Drawer] = useState<boolean>(false);
  const [currentLang, setCurrentLang] = useState<LanguageCode>(kotI18n.getLanguage());
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("online");
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(0);
  const [isEmergencyPaused, setIsEmergencyPaused] = useState<boolean>(false);
  const [autoclaveActive, setAutoclaveActive] = useState<boolean>(false);
  const [autoclaveConfirmed, setAutoclaveConfirmed] = useState<boolean>(false);

  // 86 Unavailable Dishes
  const [unavailableDishes, setUnavailableDishes] = useState<string[]>([
    "Fresh Brittany Lobster Tail",
    "Belgian Dark Chocolate Mousse",
  ]);

  // Demo Tickets with Executive Features
  const [tickets, setTickets] = useState<KOTTicket[]>([
    // Ticket 1: VIP Platinum Tasting (Table 04)
    {
      id: "t-vip-04",
      order_id: "ORD-9901",
      ticket_number: 14,
      table_number: "04",
      dining_mode: "VIP_DINE_IN",
      guest_dna: {
        name: "Emma S.",
        visit_count: 14,
        occasion: "10th Anniversary",
        preference_tags: ["Prefers Rare", "No Shellfish Contact", "Loves Burgundy"],
      },
      occasion_banner:
        "OCCASION INTELLIGENCE ACTIVATED: Auto-Add Complimentary Champagne Sabayon (+72% Delight Score). Pre-chilled flutes staged at Sommelier Bar.",
      cross_contam_alert: {
        station_history: "Station 2 Grill used for Shellfish at 19:42.",
        required_action: "Mandatory 4-step steam sterilization required before Pan-Seared Sea Bass execution.",
        is_sterilized: false,
      },
      status: "IN_PROGRESS",
      lstm_target_mins: 15.0,
      ai_accelerated_mins: 12.4,
      elapsed_seconds: 764, // 12:44
      app_sync_status: '"Your Ribeye is currently resting on the Executive Pass" • Push Dispatched',
      items: [
        {
          id: "it-1",
          name: "A5 Miyazaki Wagyu Ribeye 300g",
          qty: 1,
          modifiers: ["Medium Rare", "Black Truffle Bone Marrow Glaze", "Smoked Parsnip Velvet"],
          status: "IN_PROGRESS",
          sommelier_pairing: "2018 Château Pontet-Canet Pauillac (+₹2,400) • Accepted by Table",
        },
        {
          id: "it-2",
          name: "Wild Brittany Turbot Filet",
          qty: 1,
          modifiers: ["Poached in Champagne Butter", "Osetra Caviar emulsion", "Braised Fennel"],
          status: "PENDING",
          allergy: "SHELLFISH CROSS-CONTACT GUARD",
        },
        {
          id: "it-3",
          name: "Champagne Sabayon & Gold Berry Mille-Feuille",
          qty: 1,
          modifiers: ["10th Anniversary Tribute", "Pastry Lab Staged for 20:30 Course Mark"],
          status: "PENDING",
          is_gift: true,
        },
      ],
    },

    // Ticket 2: Haute Reserve Delivery (#DD-8821)
    {
      id: "t-dd-8821",
      order_id: "ORD-9902",
      ticket_number: 15,
      table_number: "#DD-8821",
      dining_mode: "HAUTE_DELIVERY",
      delivery_info: {
        courier_eta: "6m",
        compartment_temp: "68°C",
        packaging_seal: "Tamper-Proof Gold Foil Seal #9042 Attached",
      },
      guest_dna: {
        name: "Lord Robert V. (Penthouse B)",
        visit_count: 22,
        preference_tags: ["Low Carbon Footprint Bagging", "Dry Ice Separator"],
      },
      cv_inspection: {
        match_pct: 100,
        dish_preview: "https://images.unsplash.com/photo-1589302168068-964664d93dc0?w=150&auto=format&fit=crop&q=80",
        weight_tolerance: "Exact (+4g)",
        garnish_status: "Saffron Spiral match",
        seal_number: "Seal #9042 Attached",
      },
      status: "PENDING",
      lstm_target_mins: 12.0,
      ai_accelerated_mins: 10.0,
      elapsed_seconds: 320,
      items: [
        {
          id: "it-4",
          name: "Royal Awadhi Dum Biryani",
          qty: 1,
          modifiers: ["Aged Basmati", "Smoked Morel Mushrooms", "24k Gold leaf"],
          status: "PENDING",
        },
        {
          id: "it-5",
          name: "Charcoal Garlic Kulcha",
          qty: 2,
          modifiers: ["Tandoor baked with fermented black garlic butter"],
          status: "IN_PROGRESS",
        },
        {
          id: "it-6",
          name: "Valrhona Chocolate & Cardamom Silk",
          qty: 1,
          modifiers: ["Chilled packaging at 4°C with dry-ice isolation pod"],
          status: "PENDING",
        },
      ],
    },

    // Ticket 3: Private Salon Degustation (Table 18)
    {
      id: "t-sal-18",
      order_id: "ORD-9903",
      ticket_number: 16,
      table_number: "18 (Party of 8)",
      dining_mode: "DEGUSTATION_PRIVATE",
      multi_station_sync: {
        window_remaining: "03:40",
        haccp_temperature: "Target sear 165°C • HACCP core target 54°C verified. Maintain 3-min deglaze.",
        stations: [
          { name: "Cold Bar", dish: "Brittany Belon Oysters", status: "READY", time_rem: "PLATED • CHILL", color: "#059669" },
          { name: "Hearth", dish: "Truffle Kulcha Pods", status: "COOKING", time_rem: "IN OVEN (01:45)", color: "#D97706" },
          { name: "Grill 02", dish: "Torched Wagyu Medallions", status: "COOKING", time_rem: "SEARING (03:10)", color: "#DC2626" },
        ],
      },
      status: "IN_PROGRESS",
      lstm_target_mins: 22.0,
      ai_accelerated_mins: 18.5,
      elapsed_seconds: 510,
      items: [
        {
          id: "it-7",
          name: "Brittany Belon Oysters No. 00 (x8)",
          qty: 8,
          modifiers: ["Yuzu Kosho granita", "Finger lime caviar"],
          status: "READY",
        },
        {
          id: "it-8",
          name: "Wood-Fired Truffle Kulcha Pods (x8)",
          qty: 8,
          modifiers: ["Foie gras infusion", "French cultured butter"],
          status: "IN_PROGRESS",
        },
        {
          id: "it-9",
          name: "Torched Wagyu Medallions (x8)",
          qty: 8,
          modifiers: ["Charred scallion reduction", "Morel sponge"],
          status: "IN_PROGRESS",
        },
      ],
    },
  ]);

  // Subscribe to i18n & offline sync
  useEffect(() => {
    const unsubI18n = kotI18n.subscribe((lang) => setCurrentLang(lang));
    const unsubOffline = kotOfflineStore.onSyncStateChange((status, pending) => {
      setSyncStatus(status);
      setPendingSyncCount(pending);
    });
    return () => {
      unsubI18n();
      unsubOffline();
    };
  }, []);

  // Timer Tick - increments elapsed seconds
  useEffect(() => {
    if (isEmergencyPaused) return;
    const interval = setInterval(() => {
      setTickets((prev) =>
        prev.map((t) => ({
          ...t,
          elapsed_seconds: t.elapsed_seconds + 1,
        }))
      );
    }, 1000);
    return () => clearInterval(interval);
  }, [isEmergencyPaused]);

  // Chime audio
  const playChime = (type: "new" | "ready" | "alert") => {
    if (!isAudioEnabled) return;
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      if (type === "ready") {
        osc.frequency.setValueAtTime(523.25, ctx.currentTime);
        osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.1);
        osc.frequency.setValueAtTime(783.99, ctx.currentTime + 0.2);
        gain.gain.setValueAtTime(0.2, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.4);
        osc.start();
        osc.stop(ctx.currentTime + 0.4);
      } else {
        osc.frequency.setValueAtTime(587.33, ctx.currentTime);
        osc.frequency.setValueAtTime(880.0, ctx.currentTime + 0.1);
        gain.gain.setValueAtTime(0.2, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.35);
        osc.start();
        osc.stop(ctx.currentTime + 0.35);
      }
    } catch (e) {
      console.warn("Audio unavailable:", e);
    }
  };

  // Chef Tap Handlers
  const handleItemTap = (ticketId: string, itemId: string) => {
    setTickets((prev) =>
      prev.map((t) => {
        if (t.id !== ticketId) return t;
        const updated = t.items.map((it) => {
          if (it.id !== itemId) return it;
          if (it.status === "PENDING") return { ...it, status: "IN_PROGRESS" as const };
          if (it.status === "IN_PROGRESS") {
            playChime("ready");
            return { ...it, status: "READY" as const };
          }
          return it;
        });
        const allReady = updated.every((i) => i.status === "READY");
        return {
          ...t,
          status: allReady ? ("READY" as const) : ("IN_PROGRESS" as const),
          items: updated,
        };
      })
    );
  };

  const handleBumpTicket = (ticketId: string) => {
    playChime("new");
    kotOfflineStore.enqueueAction("kds", ticketId, "bump");
    setTickets((prev) => prev.filter((t) => t.id !== ticketId));
  };

  const handleAutoclaveConfirm = () => {
    setAutoclaveActive(true);
    setTimeout(() => {
      setAutoclaveActive(false);
      setAutoclaveConfirmed(true);
      playChime("ready");
    }, 2000);
  };

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  return (
    <div className="min-h-screen bg-[#FDFBF7] text-[#1A1A1A] font-sans flex flex-col selection:bg-[#B8962E]/20">
      {/* ========================================================================= */}
      {/* 1. TOP HEADER & NAVIGATION (Executive L'Architecture Standard) */}
      {/* ========================================================================= */}
      <header className="bg-white/95 backdrop-blur-md border-b border-[#E5E0D5] px-6 py-3.5 flex flex-wrap items-center justify-between gap-4 sticky top-0 z-30 shadow-xs">
        {/* Left: Brand Identity */}
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#B8962E] to-[#8C6D1F] flex items-center justify-center text-white font-bold text-lg shadow-sm">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-serif tracking-widest text-xs font-black uppercase text-[#B8962E]">L'Architecture</span>
                <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-[#059669]/10 text-[#059669] border border-[#059669]/30">
                  EXECUTIVE PASS • ACTIVE
                </span>
              </div>
              <h1 className="text-base font-bold tracking-tight text-[#1A1A1A] flex items-center gap-2">
                NEURAL KITCHEN INTELLIGENCE
                <span className="text-xs font-mono text-[#6B6B6B]">KDS CORE V4.7</span>
              </h1>
            </div>
          </div>

          <div className="h-6 w-px bg-[#E5E0D5] hidden md:block" />

          {/* Service Window & Live Sync */}
          <div className="hidden lg:flex items-center gap-3 text-xs text-[#6B6B6B]">
            <span>Degustation Dinner (18:00 - 23:30)</span>
            <span className="w-1 h-1 rounded-full bg-[#9E9E9E]" />
            <div className="flex items-center gap-1.5 text-[#059669] font-semibold">
              <Radio className="w-3.5 h-3.5 animate-pulse" />
              <span>Kitchen Sync: Real-time</span>
            </div>
          </div>
        </div>

        {/* Right: Language, Offline Sync, Audio, 86 Drawer */}
        <div className="flex items-center gap-2.5">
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
                ? "bg-[#FEF3C7] text-[#D97706] border-[#F59E0B]/40 shadow-xs"
                : syncStatus === "syncing"
                ? "bg-amber-50 text-[#B8962E] border-[#B8962E]/30 animate-pulse"
                : "bg-[#059669]/10 text-[#059669] border-[#059669]/30"
            }`}
          >
            {syncStatus === "offline" ? (
              <>
                <WifiOff className="w-3.5 h-3.5 text-[#D97706]" />
                <span>Offline ({pendingSyncCount})</span>
              </>
            ) : syncStatus === "syncing" ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#B8962E]" />
                <span>Syncing...</span>
              </>
            ) : (
              <>
                <Wifi className="w-3.5 h-3.5 text-[#059669]" />
                <span>Mesh Live</span>
              </>
            )}
          </div>

          {/* Audio Chime Toggle */}
          <button
            onClick={() => setIsAudioEnabled(!isAudioEnabled)}
            className="p-2 rounded-lg border border-[#E5E0D5] bg-white text-[#B8962E] hover:bg-[#F7F3EB] transition-colors"
            title="Kitchen Audio Chimes"
          >
            {isAudioEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-[#9E9E9E]" />}
          </button>

          {/* 86 List Button */}
          <button
            onClick={() => setShow86Drawer(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#DC2626]/10 text-[#DC2626] border border-[#DC2626]/20 hover:bg-[#DC2626]/20 transition-colors"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>86 List ({unavailableDishes.length})</span>
          </button>
        </div>
      </header>

      {/* ========================================================================= */}
      {/* 2. EXECUTIVE 6 KPI CARDS STRIP (Matching Screen Design) */}
      {/* ========================================================================= */}
      <section className="bg-white border-b border-[#E5E0D5] px-6 py-3.5 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {/* KPI 1: Active KOTs */}
        <div className="p-3 rounded-xl bg-[#FDFBF7] border border-[#E5E0D5]">
          <div className="text-[11px] font-bold text-[#6B6B6B] uppercase tracking-wider">Active KOT Tickets</div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-black text-[#1A1A1A]">{tickets.length}</span>
            <span className="text-[10px] font-bold text-[#059669]">100% on SLA</span>
          </div>
        </div>

        {/* KPI 2: LSTM Avg Prep Prediction */}
        <div className="p-3 rounded-xl bg-[#FDFBF7] border border-[#E5E0D5]">
          <div className="text-[11px] font-bold text-[#6B6B6B] uppercase tracking-wider">LSTM Avg Prep Pred</div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-black text-[#1A1A1A]">11.8<span className="text-xs font-normal">m</span></span>
            <span className="text-[10px] font-bold text-[#059669]">▼ 2.1m accelerated</span>
          </div>
        </div>

        {/* KPI 3: Cross-Contam Sentinels */}
        <div className="p-3 rounded-xl bg-[#FEF3C7]/40 border border-[#F59E0B]/30">
          <div className="text-[11px] font-bold text-[#D97706] uppercase tracking-wider">Cross-Contam Sentinels</div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-black text-[#D97706]">01</span>
            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-amber-100 text-amber-900 border border-amber-300">
              {autoclaveConfirmed ? "Sterilized ✓" : "Sterilizing"}
            </span>
          </div>
        </div>

        {/* KPI 4: Smart 86 Predictive Inventory */}
        <div className="p-3 rounded-xl bg-[#FDFBF7] border border-[#E5E0D5]">
          <div className="text-[11px] font-bold text-[#6B6B6B] uppercase tracking-wider">Smart 86 Predictive</div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-black text-[#1A1A1A]">02</span>
            <span className="text-[10px] font-bold text-[#B8962E]">Auto-Substitutes Live</span>
          </div>
        </div>

        {/* KPI 5: Kitchen Revenue / Minute */}
        <div className="p-3 rounded-xl bg-[#FDFBF7] border border-[#E5E0D5]">
          <div className="text-[11px] font-bold text-[#6B6B6B] uppercase tracking-wider">Kitchen Revenue / Min</div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-black text-[#1A1A1A]">₹7,250</span>
            <span className="text-[10px] font-bold text-[#059669]">▲ 18.4% WoW</span>
          </div>
        </div>

        {/* KPI 6: Waste Prevented Today */}
        <div className="p-3 rounded-xl bg-[#FDFBF7] border border-[#E5E0D5]">
          <div className="text-[11px] font-bold text-[#6B6B6B] uppercase tracking-wider">Waste Prevented Today</div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-black text-[#059669]">₹38,400</span>
            <span className="text-[10px] font-bold text-[#6B6B6B]">Eco-Metric V2</span>
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* 3. MAIN KITCHEN KANBAN BOARD (3 Specialized Operational Columns) */}
      {/* ========================================================================= */}
      <main className="flex-1 p-6 overflow-y-auto">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <AnimatePresence>
            {tickets.map((ticket) => {
              const isVIP = ticket.dining_mode === "VIP_DINE_IN";
              const isDelivery = ticket.dining_mode === "HAUTE_DELIVERY";
              const isDegustation = ticket.dining_mode === "DEGUSTATION_PRIVATE";

              return (
                <motion.div
                  key={ticket.id}
                  layout
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className={`bg-white rounded-2xl border-2 flex flex-col justify-between shadow-xs overflow-hidden transition-all ${
                    isVIP
                      ? "border-[#B8962E] ring-2 ring-[#B8962E]/15"
                      : isDegustation
                      ? "border-[#059669] ring-2 ring-[#059669]/15"
                      : "border-[#E5E0D5]"
                  }`}
                >
                  {/* --- Card Top Header --- */}
                  <div className="p-5 border-b border-[#F7F3EB] bg-[#FDFBF7]/60">
                    <div className="flex items-center justify-between">
                      {/* Badge / Category */}
                      <div className="flex items-center gap-2">
                        {isVIP && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#B8962E] text-white tracking-wider uppercase">
                            VIP PLATINUM
                          </span>
                        )}
                        {isDelivery && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#1A1A1A] text-white tracking-wider uppercase">
                            DOORDASH HAUTE RESERVE
                          </span>
                        )}
                        {isDegustation && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#059669] text-white tracking-wider uppercase">
                            PRIVATE SALON
                          </span>
                        )}

                        <span className="text-2xl font-black text-[#1A1A1A] tracking-tight">
                          {isDelivery ? ticket.table_number : `Table ${ticket.table_number}`}
                        </span>
                      </div>

                      {/* Timer */}
                      <div className="flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-mono font-bold bg-[#F7F3EB] text-[#1A1A1A] border border-[#E5E0D5]">
                        <Clock className="w-3.5 h-3.5 text-[#B8962E]" />
                        <span>⏱ {formatTimer(ticket.elapsed_seconds)}</span>
                      </div>
                    </div>

                    {/* Guest DNA / Profile Line */}
                    {ticket.guest_dna && (
                      <div className="mt-2 text-xs text-[#6B6B6B] flex items-center justify-between">
                        <span>
                          Guest DNA: <strong className="text-[#1A1A1A]">{ticket.guest_dna.name}</strong> ({ticket.guest_dna.visit_count}th Visit)
                        </span>
                        {ticket.guest_dna.occasion && (
                          <span className="px-2 py-0.2 rounded-full bg-[#B8962E]/10 text-[#B8962E] font-bold text-[10px] border border-[#B8962E]/30">
                            🎉 {ticket.guest_dna.occasion}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Occasion Intelligence Banner */}
                    {ticket.occasion_banner && (
                      <div className="mt-3 p-2.5 rounded-xl bg-gradient-to-r from-[#B8962E]/15 to-[#B8962E]/5 border border-[#B8962E]/30 text-xs font-semibold text-[#8C6D1F] flex items-start gap-2">
                        <Gift className="w-4 h-4 text-[#B8962E] shrink-0 mt-0.5" />
                        <span>{ticket.occasion_banner}</span>
                      </div>
                    )}

                    {/* LSTM vs AI Target */}
                    <div className="mt-3 flex items-center justify-between text-[11px] font-mono text-[#6B6B6B] bg-white p-2 rounded-lg border border-[#E5E0D5]">
                      <span>LSTM Target: {ticket.lstm_target_mins}m PREP</span>
                      <span className="text-[#059669] font-bold">
                        AI Target: {ticket.ai_accelerated_mins}m (accelerated)
                      </span>
                    </div>

                    {/* Cross-Contamination Sentinel Warning */}
                    {ticket.cross_contam_alert && (
                      <div className="mt-3 p-3 rounded-xl bg-amber-50/80 border border-amber-300 text-xs">
                        <div className="flex items-center gap-1.5 font-bold text-[#D97706]">
                          <AlertTriangle className="w-4 h-4 text-[#D97706]" />
                          <span>CROSS-CONTAMINATION SENTINEL TRIGGERED</span>
                        </div>
                        <p className="text-[11px] text-[#8C6D1F] mt-1">
                          {ticket.cross_contam_alert.station_history} {ticket.cross_contam_alert.required_action}
                        </p>
                        <div className="mt-2 flex items-center justify-between">
                          <button
                            onClick={handleAutoclaveConfirm}
                            disabled={autoclaveConfirmed || autoclaveActive}
                            className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                              autoclaveConfirmed
                                ? "bg-[#059669] text-white cursor-default"
                                : autoclaveActive
                                ? "bg-amber-400 text-amber-900 animate-pulse"
                                : "bg-[#B8962E] hover:bg-[#8C6D1F] text-white shadow-xs"
                            }`}
                          >
                            {autoclaveConfirmed ? "AUTOCLAVE CYCLE CONFIRMED ✓" : autoclaveActive ? "STERILIZING IN PROGRESS..." : "CONFIRM AUTOCLAVE CYCLE"}
                          </button>
                          <span className="text-[10px] text-[#6B6B6B]">Sensor Sync: Sterilizer #02</span>
                        </div>
                      </div>
                    )}

                    {/* Computer Vision Check (Haute Delivery) */}
                    {ticket.cv_inspection && (
                      <div className="mt-3 p-3 rounded-xl bg-[#FDFBF7] border border-[#E5E0D5]">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-[#1A1A1A]">
                            <Camera className="w-4 h-4 text-[#B8962E]" />
                            <span>COMPUTER VISION AUTOMATED CHECK</span>
                          </div>
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#059669] text-white">
                            {ticket.cv_inspection.match_pct}% Match
                          </span>
                        </div>
                        <div className="mt-2 flex items-center gap-3 text-[11px] text-[#6B6B6B]">
                          <img
                            src={ticket.cv_inspection.dish_preview}
                            alt="dish"
                            className="w-12 h-12 rounded-lg object-cover border border-[#E5E0D5]"
                          />
                          <div>
                            <div>Weight Tolerance: <strong>{ticket.cv_inspection.weight_tolerance}</strong></div>
                            <div>Garnish Geometry: <strong>{ticket.cv_inspection.garnish_status}</strong></div>
                            <div className="text-[#059669] font-bold">{ticket.cv_inspection.seal_number}</div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Multi-Station Synchronous Pipeline (Degustation) */}
                    {ticket.multi_station_sync && (
                      <div className="mt-3 p-3 rounded-xl bg-[#FDFBF7] border border-[#E5E0D5]">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-[#1A1A1A] uppercase">Multi-Station Synchronous Pipeline</span>
                          <span className="font-mono font-bold text-[#B8962E]">Sync Window: {ticket.multi_station_sync.window_remaining}</span>
                        </div>
                        <div className="mt-2 flex flex-col gap-1.5">
                          {ticket.multi_station_sync.stations.map((st, i) => (
                            <div key={i} className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white border border-[#E5E0D5] text-xs">
                              <span className="font-semibold">{st.name}: {st.dish}</span>
                              <span
                                className="text-[10px] font-bold px-2 py-0.5 rounded text-white"
                                style={{ backgroundColor: st.color }}
                              >
                                {st.time_rem}
                              </span>
                            </div>
                          ))}
                        </div>
                        <p className="text-[10px] text-[#6B6B6B] italic mt-2 border-t border-[#E5E0D5] pt-1">
                          Virtual Sous-Chef: {ticket.multi_station_sync.haccp_temperature}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* --- Card Items Body --- */}
                  <div className="p-5 flex-1 flex flex-col gap-3 overflow-y-auto max-h-80">
                    {ticket.items.map((item) => {
                      const isReady = item.status === "READY";
                      const isCooking = item.status === "IN_PROGRESS";

                      return (
                        <div
                          key={item.id}
                          onClick={() => handleItemTap(ticket.id, item.id)}
                          className={`p-3.5 rounded-xl border cursor-pointer transition-all duration-150 select-none active:scale-[0.98] ${
                            isReady
                              ? "bg-[#059669]/5 border-[#059669]/30 text-[#059669]"
                              : isCooking
                              ? "bg-[#B8962E]/10 border-[#B8962E]/40 text-[#1A1A1A]"
                              : "bg-[#FDFBF7] border-[#E5E0D5] text-[#1A1A1A] hover:bg-[#F7F3EB]"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-2.5">
                              <span
                                className={`w-6 h-6 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 ${
                                  isReady
                                    ? "bg-[#059669] text-white"
                                    : isCooking
                                    ? "bg-[#B8962E] text-white"
                                    : "bg-[#E5E0D5] text-[#1A1A1A]"
                                }`}
                              >
                                {item.qty}x
                              </span>
                              <div>
                                <div className={`text-xs font-bold ${isReady ? "line-through text-[#6B6B6B]" : "text-[#1A1A1A]"}`}>
                                  {item.name}
                                </div>

                                {/* Modifiers */}
                                {item.modifiers && item.modifiers.length > 0 && (
                                  <div className="flex flex-wrap gap-1 mt-1">
                                    {item.modifiers.map((mod, mi) => (
                                      <span
                                        key={mi}
                                        className="text-[10px] font-semibold text-[#8C6D1F] bg-[#B8962E]/10 px-1.5 py-0.2 rounded"
                                      >
                                        + {mod}
                                      </span>
                                    ))}
                                  </div>
                                )}

                                {/* Sommelier Pairing */}
                                {item.sommelier_pairing && (
                                  <div className="mt-1.5 flex items-center gap-1 text-[10px] font-bold text-[#8C6D1F] bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                                    <Wine className="w-3 h-3 text-[#B8962E] shrink-0" />
                                    <span>Sommelier ML Match: {item.sommelier_pairing}</span>
                                  </div>
                                )}

                                {/* Allergy Tag */}
                                {item.allergy && (
                                  <div className="mt-1.5 flex items-center gap-1 text-[10px] font-bold text-[#DC2626] bg-[#DC2626]/10 px-2 py-0.5 rounded border border-[#DC2626]/20">
                                    <AlertTriangle className="w-3 h-3 shrink-0" />
                                    <span>{item.allergy}</span>
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Status Checkmark */}
                            <div>
                              {isReady ? (
                                <CheckCircle2 className="w-5 h-5 text-[#059669]" />
                              ) : isCooking ? (
                                <Flame className="w-4 h-4 text-[#B8962E] animate-bounce" />
                              ) : (
                                <div className="w-3.5 h-3.5 rounded-full border-2 border-[#9E9E9E]" />
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* --- Card Bottom Actions --- */}
                  <div className="p-4 border-t border-[#F7F3EB] bg-[#FDFBF7]/60 flex flex-col gap-2">
                    {ticket.app_sync_status && (
                      <div className="text-[10px] text-[#6B6B6B] italic px-1 flex items-center justify-between">
                        <span>{ticket.app_sync_status}</span>
                      </div>
                    )}

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleBumpTicket(ticket.id)}
                        className="flex-1 py-3 px-4 rounded-xl font-bold text-xs bg-[#B8962E] hover:bg-[#8C6D1F] text-white shadow-xs active:scale-95 transition-all flex items-center justify-center gap-2"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>
                          {isDegustation
                            ? "SYNCHRONIZE COURSE EXPEDITE"
                            : isDelivery
                            ? "COMPLETE CV INSPECTION & HANDOVER"
                            : "EXPEDITE PASS / BUMP"}
                        </span>
                      </button>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      </main>

      {/* ========================================================================= */}
      {/* 4. REAL-TIME KITCHEN TELEMETRY MATRIX (Bottom Dashboard Section) */}
      {/* ========================================================================= */}
      <section className="bg-white border-t border-[#E5E0D5] px-6 py-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 shadow-xs">
        {/* Card 1: Kitchen Station Matrix */}
        <div className="p-4 rounded-2xl bg-[#FDFBF7] border border-[#E5E0D5]">
          <div className="flex items-center justify-between text-xs pb-2 border-b border-[#E5E0D5]">
            <span className="font-bold text-[#1A1A1A] uppercase tracking-wider flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-[#B8962E]" />
              Station RT-Load Matrix
            </span>
            <span className="text-[10px] font-bold text-[#059669]">Live RT-Load</span>
          </div>
          <div className="mt-3 flex flex-col gap-2.5">
            {/* Grill */}
            <div>
              <div className="flex justify-between text-[11px] font-semibold">
                <span>Grill • Stn 01</span>
                <span className="text-[#DC2626] font-bold">88% Saturation</span>
              </div>
              <div className="w-full h-1.5 bg-[#E5E0D5] rounded-full overflow-hidden mt-1">
                <div className="h-full bg-[#DC2626] rounded-full" style={{ width: "88%" }} />
              </div>
            </div>
            {/* Hearth / Tandoor */}
            <div>
              <div className="flex justify-between text-[11px] font-semibold">
                <span>Hearth / Tandoor</span>
                <span className="text-[#D97706] font-bold">62% Re-routing</span>
              </div>
              <div className="w-full h-1.5 bg-[#E5E0D5] rounded-full overflow-hidden mt-1">
                <div className="h-full bg-[#D97706] rounded-full" style={{ width: "62%" }} />
              </div>
            </div>
            {/* Cold Raw Bar */}
            <div>
              <div className="flex justify-between text-[11px] font-semibold">
                <span>Cold Raw Bar</span>
                <span className="text-[#059669] font-bold">34% Optimal</span>
              </div>
              <div className="w-full h-1.5 bg-[#E5E0D5] rounded-full overflow-hidden mt-1">
                <div className="h-full bg-[#059669] rounded-full" style={{ width: "34%" }} />
              </div>
            </div>
            {/* Executive Pass */}
            <div>
              <div className="flex justify-between text-[11px] font-semibold">
                <span>Executive Pass</span>
                <span className="text-[#B8962E] font-bold">71% Turnover</span>
              </div>
              <div className="w-full h-1.5 bg-[#E5E0D5] rounded-full overflow-hidden mt-1">
                <div className="h-full bg-[#B8962E] rounded-full" style={{ width: "71%" }} />
              </div>
            </div>
          </div>
          <div className="mt-3 pt-2 border-t border-[#E5E0D5] flex justify-between text-[10px] text-[#6B6B6B]">
            <span>Auto-Rebalancing Active</span>
            <span className="font-mono">Delta: ±4.3%</span>
          </div>
        </div>

        {/* Card 2: Variance & Bottlenecks */}
        <div className="p-4 rounded-2xl bg-[#FDFBF7] border border-[#E5E0D5]">
          <div className="flex items-center justify-between text-xs pb-2 border-b border-[#E5E0D5]">
            <span className="font-bold text-[#1A1A1A] uppercase tracking-wider flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-[#B8962E]" />
              Variance & Bottlenecks
            </span>
            <span className="text-[10px] font-bold text-[#059669]">-1.2m Avg</span>
          </div>
          {/* Waveform Spline SVG */}
          <div className="mt-3 h-14 flex items-center justify-center">
            <svg className="w-full h-12 text-[#B8962E]" viewBox="0 0 200 40" fill="none">
              <path
                d="M0 25 Q 25 5, 50 25 T 100 20 T 150 30 T 200 15"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </svg>
          </div>
          <div className="flex flex-col gap-1 mt-1 text-[11px]">
            <div className="flex items-center justify-between px-2 py-1 rounded bg-white border border-[#E5E0D5]">
              <span>Sous-vide thawing queue</span>
              <span className="text-[#059669] font-bold text-[10px]">Resolved (19:20)</span>
            </div>
            <div className="flex items-center justify-between px-2 py-1 rounded bg-white border border-[#E5E0D5]">
              <span>Pastry lab chocolate tempering</span>
              <span className="text-[#D97706] font-bold text-[10px]">Latency (+45s)</span>
            </div>
          </div>
          <div className="mt-2 text-[10px] text-[#6B6B6B] flex justify-between">
            <span>Model: ARIMA + Gaussian ML</span>
            <span className="font-bold text-[#059669]">98.2% Confidence</span>
          </div>
        </div>

        {/* Card 3: Sous-Chef Performance */}
        <div className="p-4 rounded-2xl bg-[#FDFBF7] border border-[#E5E0D5]">
          <div className="flex items-center justify-between text-xs pb-2 border-b border-[#E5E0D5]">
            <span className="font-bold text-[#1A1A1A] uppercase tracking-wider flex items-center gap-1.5">
              <Award className="w-4 h-4 text-[#B8962E]" />
              Sous-Chef Performance
            </span>
            <span className="text-[10px] font-bold text-[#B8962E]">Current Shift</span>
          </div>
          <div className="mt-3 flex flex-col gap-2">
            <div className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-white border border-[#E5E0D5] text-xs">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#B8962E]/15 text-[#B8962E] flex items-center justify-center font-bold text-[10px]">
                  AM
                </span>
                <div>
                  <div className="font-bold">Chef Arjun Menon</div>
                  <div className="text-[10px] text-[#6B6B6B]">Grill & Hearth</div>
                </div>
              </div>
              <span className="font-bold text-[#059669]">98.4% (32)</span>
            </div>
            <div className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-white border border-[#E5E0D5] text-xs">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#059669]/15 text-[#059669] flex items-center justify-center font-bold text-[10px]">
                  SL
                </span>
                <div>
                  <div className="font-bold">Chef Sofia Laurent</div>
                  <div className="text-[10px] text-[#6B6B6B]">Cold & Caviar</div>
                </div>
              </div>
              <span className="font-bold text-[#059669]">97.1% (28)</span>
            </div>
            <div className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-white border border-[#E5E0D5] text-xs">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-purple-100 text-purple-800 flex items-center justify-center font-bold text-[10px]">
                  MD
                </span>
                <div>
                  <div className="font-bold">Chef Marcus Depont</div>
                  <div className="text-[10px] text-[#6B6B6B]">Pastry & Pass QA</div>
                </div>
              </div>
              <span className="font-bold text-[#059669]">96.8% (24)</span>
            </div>
          </div>
          <div className="mt-2 pt-1 border-t border-[#E5E0D5] flex justify-between text-[10px] text-[#6B6B6B]">
            <span>Gamification Active</span>
            <span className="font-bold text-[#B8962E]">+450 Karma Pts</span>
          </div>
        </div>

        {/* Card 4: HACCP Digital Audit */}
        <div className="p-4 rounded-2xl bg-[#FDFBF7] border border-[#E5E0D5]">
          <div className="flex items-center justify-between text-xs pb-2 border-b border-[#E5E0D5]">
            <span className="font-bold text-[#1A1A1A] uppercase tracking-wider flex items-center gap-1.5">
              <Thermometer className="w-4 h-4 text-[#B8962E]" />
              HACCP Digital Audit
            </span>
            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-900 border border-emerald-300">
              ISO 22000
            </span>
          </div>
          <div className="mt-3 flex flex-col gap-1.5 text-[11px]">
            <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white border border-[#E5E0D5]">
              <span>Walk-in Freezer 01</span>
              <span className="font-mono font-bold text-[#059669]">-21.4°C (Optimal)</span>
            </div>
            <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white border border-[#E5E0D5]">
              <span>Fish & Meat Dry-Ager</span>
              <span className="font-mono font-bold text-[#059669]">+1.5°C • 82% Hum</span>
            </div>
            <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white border border-[#E5E0D5]">
              <span>Dishwasher Sanitizer</span>
              <span className="font-mono font-bold text-[#059669]">84.6°C (Rinse Logged)</span>
            </div>
          </div>
          <div className="mt-2 pt-1 border-t border-[#E5E0D5] flex justify-between text-[10px] text-[#6B6B6B]">
            <span>Michelin Safety Grade: <strong className="text-[#059669]">A+</strong></span>
            <span className="font-bold text-[#059669]">100% In-Compliance</span>
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* 5. BOTTOM VOICE-ACTIVATED COMMAND STRIP & EMERGENCY PAUSE */}
      {/* ========================================================================= */}
      <footer className="bg-white/95 backdrop-blur-md border-t border-[#E5E0D5] px-6 py-3 flex flex-wrap items-center justify-between gap-4 sticky bottom-0 z-20">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-[#B8962E]/10 text-[#B8962E] flex items-center justify-center">
            <Mic className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-[#1A1A1A] flex items-center gap-2">
              VOICE-ACTIVATED KITCHEN COMMANDS LOADED
              <span className="w-2 h-2 rounded-full bg-[#059669] animate-ping" />
            </div>
            <p className="text-[11px] text-[#6B6B6B]">
              Trigger words: <em>"Bump Ticket 04"</em> • <em>"Reroute Grill to Hearth"</em> • <em>"Flag Allergen Table 12"</em>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setIsEmergencyPaused(!isEmergencyPaused)}
            className={`px-4 py-2 rounded-xl text-xs font-bold border transition-all ${
              isEmergencyPaused
                ? "bg-[#DC2626] text-white border-[#DC2626] shadow-sm animate-pulse"
                : "bg-white text-[#DC2626] border-[#DC2626]/30 hover:bg-[#DC2626]/10"
            }`}
          >
            {isEmergencyPaused ? "RESUME KITCHEN SERVICE" : "EMERGENCY KITCHEN PAUSE"}
          </button>

          <button
            onClick={() => playChime("new")}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-[#B8962E] hover:bg-[#8C6D1F] text-white shadow-xs"
          >
            BROADCAST TO ALL STATIONS
          </button>
        </div>
      </footer>

      {/* --- 86 Management Drawer Modal --- */}
      <AnimatePresence>
        {show86Drawer && (
          <div className="fixed inset-0 z-50 flex items-center justify-end bg-black/40 backdrop-blur-xs">
            <motion.div
              initial={{ x: 400, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: 400, opacity: 0 }}
              className="w-full max-w-md h-full bg-white p-6 shadow-2xl flex flex-col justify-between border-l border-[#E5E0D5]"
            >
              <div>
                <div className="flex items-center justify-between pb-4 border-b border-[#E5E0D5]">
                  <div className="flex items-center gap-2 text-[#DC2626]">
                    <ShieldAlert className="w-6 h-6" />
                    <h2 className="text-base font-bold text-[#1A1A1A]">Smart 86 Inventory Stockout</h2>
                  </div>
                  <button
                    onClick={() => setShow86Drawer(false)}
                    className="p-1 rounded-md text-[#9E9E9E] hover:text-[#1A1A1A]"
                  >
                    <XCircle className="w-5 h-5" />
                  </button>
                </div>

                <p className="text-xs text-[#6B6B6B] mt-2">
                  Items toggled OFF will be immediately 86'd across POS, QR Ordering, Swiggy, and Zomato menus with AI auto-substitutions.
                </p>

                <div className="mt-4 flex flex-col gap-2 overflow-y-auto max-h-[65vh]">
                  {[
                    "A5 Miyazaki Wagyu Ribeye 300g",
                    "Wild Brittany Turbot Filet",
                    "Fresh Brittany Lobster Tail",
                    "Royal Awadhi Dum Biryani",
                    "Belgian Dark Chocolate Mousse",
                    "Wood-Fired Truffle Kulcha Pods",
                  ].map((dish) => {
                    const is86 = unavailableDishes.includes(dish);
                    return (
                      <div
                        key={dish}
                        onClick={() => {
                          if (is86) {
                            setUnavailableDishes((prev) => prev.filter((d) => d !== dish));
                          } else {
                            setUnavailableDishes((prev) => [...prev, dish]);
                            kotOfflineStore.enqueueAction("kds", "86-dish", "eighty_six", { dish_name: dish });
                          }
                        }}
                        className={`p-3 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                          is86
                            ? "bg-[#DC2626]/10 border-[#DC2626]/30 text-[#DC2626]"
                            : "bg-[#FDFBF7] border-[#E5E0D5] text-[#1A1A1A] hover:bg-[#F7F3EB]"
                        }`}
                      >
                        <span className="text-xs font-semibold">{dish}</span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            is86 ? "bg-[#DC2626] text-white" : "bg-[#059669]/15 text-[#059669]"
                          }`}
                        >
                          {is86 ? "86'D (OUT OF STOCK)" : "AVAILABLE"}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="pt-4 border-t border-[#E5E0D5]">
                <button
                  onClick={() => setShow86Drawer(false)}
                  className="w-full py-2.5 rounded-xl bg-[#B8962E] hover:bg-[#8C6D1F] text-white text-xs font-bold shadow-sm"
                >
                  Done & Close
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
