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
    <div style={{ background: "#FDFBF7", minHeight: "100dvh", color: "#1A1A1A", fontFamily: "'Inter', sans-serif" }} className="flex flex-col justify-between p-4 sm:p-8 relative overflow-hidden">
      {/* Header Bar */}
      <header className="relative z-10 max-w-5xl w-full mx-auto flex items-center justify-between py-4 border-b border-[#E5E0D5]">
        <div className="flex items-center gap-3">
          <div style={{ background: "linear-gradient(135deg, #B8962E, #967822)" }} className="w-10 h-10 rounded-2xl flex items-center justify-center text-white shadow-md">
            <UtensilsCrossed size={20} />
          </div>
          <div>
            <h1 style={{ fontFamily: "'Playfair Display', serif" }} className="text-xl font-bold tracking-tight text-[#1A1A1A]">
              MenuKit AI
            </h1>
            <p className="text-[10px] text-[#B8962E] font-bold tracking-wider uppercase">
              B2B SaaS Restaurant Platform
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate("/admin/login")}
            style={{ background: "#1A1A1A", color: "#FFFFFF" }}
            className="px-4 py-2 rounded-xl font-bold text-xs shadow-sm transition-all cursor-pointer flex items-center gap-1.5 hover:opacity-90"
          >
            <Lock size={14} />
            Hotel Admin Login
          </button>
          <button
            onClick={() => navigate("/super-admin")}
            style={{ background: "linear-gradient(135deg, #B8962E, #967822)", color: "#FFFFFF" }}
            className="px-4 py-2 rounded-xl font-bold text-xs shadow-sm transition-all cursor-pointer flex items-center gap-1.5 hover:opacity-90"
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
            style={{ background: "rgba(184,150,46,0.12)", border: "1px solid rgba(184,150,46,0.3)", color: "#B8962E" }}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold shadow-inner"
          >
            <Sparkles size={14} className="text-[#B8962E] animate-pulse" />
            <span>Multi-Tenant Contactless B2B SaaS Infrastructure</span>
          </motion.div>

          <motion.h2
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            style={{ fontFamily: "'Playfair Display', serif" }}
            className="text-3xl sm:text-5xl font-extrabold leading-tight text-[#1A1A1A]"
          >
            Smart AI Platform for Hotels & Restaurants
          </motion.h2>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="text-sm sm:text-base text-[#6B6B6B] max-w-2xl mx-auto font-medium"
          >
            Hotel owners & managers log into their dedicated portal to manage live KDS kitchen orders, floor plan tables, and generate QR code standees. Customers access hotel menus exclusively by scanning table QR codes or discovering nearby properties.
          </motion.p>
        </div>

        {/* 2 Core B2B Portals Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl mx-auto">
          {/* Card 1: Hotel Management Portal Login */}
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            style={{ background: "#FFFFFF", borderColor: "#E5E0D5" }}
            className="p-8 rounded-3xl border shadow-lg flex flex-col justify-between space-y-6 hover:shadow-xl transition-all group"
          >
            <div className="space-y-4">
              <div style={{ background: "rgba(184,150,46,0.12)", border: "1px solid rgba(184,150,46,0.25)", color: "#B8962E" }} className="w-14 h-14 rounded-2xl flex items-center justify-center group-hover:scale-110 transition-transform">
                <Building2 size={28} />
              </div>
              <div>
                <span className="text-[10px] font-extrabold text-[#B8962E] tracking-wider uppercase">
                  Protected Hotel Portal
                </span>
                <h3 style={{ fontFamily: "'Playfair Display', serif" }} className="text-2xl font-bold text-[#1A1A1A] mt-1">
                  Hotel Management Login
                </h3>
                <p className="text-xs text-[#6B6B6B] mt-2 leading-relaxed">
                  Log into your hotel admin portal to view KDS kitchen live status, floor plan tables, menu catalog, and generate table QR codes. Requires hotel admin credentials.
                </p>
              </div>
            </div>

            <button
              onClick={() => navigate("/admin/login")}
              style={{ background: "#1A1A1A", color: "#FFFFFF" }}
              className="w-full py-3.5 rounded-xl font-bold text-xs cursor-pointer shadow-md flex items-center justify-center gap-2 transition-all hover:bg-[#333333]"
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
            style={{ background: "#FFFFFF", borderColor: "#E5E0D5" }}
            className="p-8 rounded-3xl border shadow-lg flex flex-col justify-between space-y-6 hover:shadow-xl transition-all group"
          >
            <div className="space-y-4">
              <div style={{ background: "rgba(184,150,46,0.12)", border: "1px solid rgba(184,150,46,0.25)", color: "#B8962E" }} className="w-14 h-14 rounded-2xl flex items-center justify-center group-hover:scale-110 transition-transform">
                <ShieldCheck size={28} />
              </div>
              <div>
                <span className="text-[10px] font-extrabold text-[#B8962E] tracking-wider uppercase">
                  Platform Executive Dashboard
                </span>
                <h3 style={{ fontFamily: "'Playfair Display', serif" }} className="text-2xl font-bold text-[#1A1A1A] mt-1">
                  Super Admin Portal
                </h3>
                <p className="text-xs text-[#6B6B6B] mt-2 leading-relaxed">
                  Multi-tenant platform oversight: Monitor registered tenant hotels, MRR subscription revenues, AI analytics health, and manage platform tenants.
                </p>
              </div>
            </div>

            <button
              onClick={() => navigate("/super-admin")}
              style={{ background: "linear-gradient(135deg, #B8962E, #967822)", color: "#FFFFFF" }}
              className="w-full py-3.5 rounded-xl font-bold text-xs cursor-pointer shadow-md flex items-center justify-center gap-2 transition-all hover:opacity-95"
            >
              <ShieldCheck size={16} className="text-amber-200" />
              <span>Open Super Admin Dashboard</span>
              <ArrowRight size={16} />
            </button>
          </motion.div>
        </div>
      </main>

      {/* Footer Bar */}
      <footer className="relative z-10 max-w-5xl w-full mx-auto flex items-center justify-between py-4 border-t border-[#E5E0D5] text-xs text-[#6B6B6B]">
        <p>© 2026 MenuKit AI B2B SaaS Platform. All rights reserved.</p>
        <div className="flex items-center gap-4">
          <button onClick={() => navigate("/admin/login")} className="hover:text-[#B8962E] transition-colors cursor-pointer font-medium">
            Hotel Admin Login
          </button>
          <button onClick={() => navigate("/super-admin")} className="hover:text-[#B8962E] transition-colors cursor-pointer font-medium">
            Super Admin
          </button>
        </div>
      </footer>
    </div>
  );
}
