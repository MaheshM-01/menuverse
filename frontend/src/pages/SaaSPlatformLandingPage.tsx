/**
 * B2B SaaS Platform Landing Page — Root Homepage (http://localhost:3000/)
 * - Focuses strictly on B2B Hotel Onboarding / Login & Super Admin CEO Portal
 * - Customer dining app removed from home page (customers access exclusively via hotel QR code scanning)
 */

import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Building2,
  ShieldCheck,
  Sparkles,
  UtensilsCrossed,
  ArrowRight,
  Lock,
} from "lucide-react";
import ThreeBackground from "../components/ThreeBackground";

export default function SaaSPlatformLandingPage() {
  const navigate = useNavigate();

  return (
    <div className="min-h-dvh flex flex-col justify-between p-4 sm:p-8 relative overflow-hidden bg-slate-950 text-white">
      {/* 3D WebGL Ambient Particle Canvas Background */}
      <ThreeBackground />

      {/* Header Bar */}
      <header className="relative z-10 max-w-5xl w-full mx-auto flex items-center justify-between py-4 border-b border-white/10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-purple-600 via-indigo-600 to-cyan-400 flex items-center justify-center text-white shadow-lg shadow-purple-500/30">
            <UtensilsCrossed size={20} />
          </div>
          <div>
            <h1 className="text-lg font-black tracking-tight bg-gradient-to-r from-white via-purple-200 to-indigo-300 bg-clip-text text-transparent">
              MenuKit AI
            </h1>
            <p className="text-[11px] text-purple-400 font-semibold tracking-wider uppercase">
              B2B SaaS Restaurant Platform
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate("/admin/login")}
            className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs shadow-lg shadow-purple-500/25 transition-all cursor-pointer flex items-center gap-1.5"
          >
            <Lock size={14} />
            Hotel Admin Login
          </button>
          <button
            onClick={() => navigate("/super-admin")}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-white font-bold text-xs shadow-lg shadow-amber-500/25 transition-all cursor-pointer flex items-center gap-1.5"
          >
            <ShieldCheck size={14} className="text-amber-200" />
            Super Admin
          </button>
        </div>
      </header>

      {/* Hero Content Section */}
      <main className="relative z-10 max-w-5xl w-full mx-auto py-12 space-y-10 my-auto">
        <div className="text-center max-w-3xl mx-auto space-y-4">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-purple-500/10 border border-purple-500/30 text-purple-300 text-xs font-bold shadow-inner"
          >
            <Sparkles size={14} className="text-amber-400 animate-pulse" />
            <span>Multi-Tenant Contactless B2B SaaS Infrastructure</span>
          </motion.div>

          <motion.h2
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="text-3xl sm:text-5xl font-black leading-tight bg-gradient-to-r from-white via-purple-100 to-indigo-200 bg-clip-text text-transparent"
          >
            Smart AI Platform for Hotels & Restaurants
          </motion.h2>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="text-sm sm:text-base text-gray-400 max-w-2xl mx-auto font-medium"
          >
            Hotel owners & managers log into their dedicated portal to manage live KDS kitchen orders, floor plan tables, and generate QR code standees. Customers access hotel menus exclusively by scanning table QR codes.
          </motion.p>
        </div>

        {/* 2 Core B2B Portals Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl mx-auto">
          {/* Card 1: Hotel Management Portal Login */}
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="p-8 rounded-3xl glass border border-purple-500/30 bg-gradient-to-b from-purple-950/40 via-slate-900 to-slate-950 shadow-2xl flex flex-col justify-between space-y-6 hover:border-purple-400/60 transition-all group"
          >
            <div className="space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-purple-600/20 border border-purple-500/40 flex items-center justify-center text-purple-400 group-hover:scale-110 transition-transform">
                <Building2 size={28} />
              </div>
              <div>
                <span className="text-[10px] font-extrabold text-purple-400 tracking-wider uppercase">
                  Protected Hotel Portal
                </span>
                <h3 className="text-2xl font-bold text-white mt-1">
                  Hotel Management Login
                </h3>
                <p className="text-xs text-gray-400 mt-2 leading-relaxed">
                  Log into your hotel admin portal to view KDS kitchen live status, floor plan tables, menu catalog, and generate table QR codes. Requires hotel admin credentials.
                </p>
              </div>
            </div>

            <button
              onClick={() => navigate("/admin/login")}
              className="w-full py-3.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs cursor-pointer shadow-lg shadow-purple-500/30 flex items-center justify-center gap-2 transition-all"
            >
              <Lock size={16} />
              <span>Login to Hotel Admin</span>
              <ArrowRight size={16} />
            </button>
          </motion.div>

          {/* Card 2: CEO Super Admin Portal */}
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
            className="p-8 rounded-3xl glass border border-amber-500/30 bg-gradient-to-b from-amber-950/20 via-slate-900 to-slate-950 shadow-2xl flex flex-col justify-between space-y-6 hover:border-amber-400/60 transition-all group"
          >
            <div className="space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 group-hover:scale-110 transition-transform">
                <ShieldCheck size={28} />
              </div>
              <div>
                <span className="text-[10px] font-extrabold text-amber-400 tracking-wider uppercase">
                  Platform Executive Dashboard
                </span>
                <h3 className="text-2xl font-bold text-white mt-1">
                  Super Admin Portal
                </h3>
                <p className="text-xs text-gray-400 mt-2 leading-relaxed">
                  Multi-tenant platform oversight: Monitor registered tenant hotels, MRR subscription revenues, AI analytics health, and manage platform tenants.
                </p>
              </div>
            </div>

            <button
              onClick={() => navigate("/super-admin")}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-white font-bold text-xs cursor-pointer shadow-lg shadow-amber-500/30 flex items-center justify-center gap-2 transition-all"
            >
              <ShieldCheck size={16} className="text-amber-200" />
              <span>Open Super Admin Dashboard</span>
              <ArrowRight size={16} />
            </button>
          </motion.div>
        </div>
      </main>

      {/* Footer Bar */}
      <footer className="relative z-10 max-w-5xl w-full mx-auto flex items-center justify-between py-4 border-t border-white/10 text-xs text-gray-400">
        <p>© 2026 MenuKit AI B2B SaaS Platform. All rights reserved.</p>
        <div className="flex items-center gap-4">
          <button onClick={() => navigate("/admin/login")} className="hover:text-purple-300 transition-colors cursor-pointer">
            Hotel Admin Login
          </button>
          <button onClick={() => navigate("/super-admin")} className="hover:text-purple-300 transition-colors cursor-pointer">
            Super Admin
          </button>
        </div>
      </footer>
    </div>
  );
}
