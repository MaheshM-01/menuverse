/**
 * DiscoverPage — Global Store Discovery with interactive list.
 * Public page at /discover — no auth required.
 * ISOLATED PAGE — Does NOT modify any existing page.
 */

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import {
  Search,
  MapPin,
  Navigation,
  Star,
  ChefHat,
  Loader2,
  ExternalLink,
  Sparkles,
  Globe,
} from "lucide-react";
import { getApiHost } from "../lib/api";

interface Restaurant {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  currency: string;
  plan_tier: string;
  menu_url: string;
  distance_km?: number | null;
}

export default function DiscoverPage() {
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [userLocation, setUserLocation] = useState<{
    lat: number;
    lon: number;
  } | null>(null);
  const [locating, setLocating] = useState(false);
  const navigate = useNavigate();

  // Fetch restaurants
  const fetchRestaurants = async (search?: string, lat?: number, lon?: number) => {
    setLoading(true);
    try {
      let url = `${getApiHost()}/api/v1/discover/restaurants?limit=20`;
      if (search) url += `&search=${encodeURIComponent(search)}`;
      if (lat !== undefined && lon !== undefined) {
        url += `&lat=${lat}&lon=${lon}&radius_km=50`;
      }
      const res = await fetch(url);
      const data = await res.json();
      setRestaurants(data.restaurants || []);
    } catch {
      setRestaurants([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRestaurants();
  }, []);

  // Search with debounce
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchRestaurants(
        searchQuery || undefined,
        userLocation?.lat,
        userLocation?.lon
      );
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery, userLocation]);

  // Get user location
  const handleLocateMe = () => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLocation({ lat: pos.coords.latitude, lon: pos.coords.longitude });
        setLocating(false);
      },
      () => {
        setLocating(false);
      }
    );
  };

  const tierBadge = (tier: string) => {
    const colors: Record<string, string> = {
      starter: "bg-gray-500/20 text-gray-300 border-gray-500/30",
      professional: "bg-purple-500/20 text-purple-300 border-purple-500/30",
      enterprise: "bg-amber-500/20 text-amber-300 border-amber-500/30",
    };
    return colors[tier] || colors.starter;
  };

  return (
    <div className="min-h-dvh bg-[var(--color-bg-primary)]">
      {/* Hero Header */}
      <div className="relative overflow-hidden">
        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "radial-gradient(circle at 30% 30%, rgba(99,102,241,0.15), transparent 50%), radial-gradient(circle at 70% 70%, rgba(236,72,153,0.1), transparent 50%)",
          }}
        />
        <div className="relative z-10 px-4 py-12 sm:py-16 text-center max-w-2xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
          >
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-purple-500/10 border border-purple-500/20 text-purple-300 text-xs font-semibold">
              <Globe size={14} className="text-purple-400" />
              MenuVerse Global Discovery
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
              Discover{" "}
              <span className="bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent">
                Amazing Restaurants
              </span>
            </h1>
            <p className="text-sm text-gray-400 max-w-md mx-auto">
              Find AI-powered restaurants near you with 3D menus, instant QR ordering, and premium dining experiences.
            </p>
          </motion.div>
        </div>
      </div>

      {/* Search + Location */}
      <div className="px-4 max-w-2xl mx-auto space-y-3 -mt-4">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search restaurants..."
              className="w-full pl-10 pr-4 py-3 rounded-xl glass border border-white/10 text-sm text-white placeholder:text-gray-500 focus:outline-none focus:border-purple-500/50"
            />
          </div>
          <button
            onClick={handleLocateMe}
            disabled={locating}
            className="flex items-center gap-2 px-4 py-3 rounded-xl glass border border-white/10 text-sm font-semibold text-purple-300 hover:bg-white/5 cursor-pointer transition-colors disabled:opacity-50"
          >
            {locating ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Navigation size={16} />
            )}
            Near Me
          </button>
        </div>

        {userLocation && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            className="flex items-center gap-2 text-xs text-emerald-400"
          >
            <MapPin size={12} />
            Location enabled • Showing restaurants within 50km
          </motion.div>
        )}
      </div>

      {/* Restaurant List */}
      <div className="px-4 py-8 max-w-2xl mx-auto">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 size={32} className="animate-spin text-purple-400" />
          </div>
        ) : restaurants.length === 0 ? (
          <div className="text-center py-16">
            <ChefHat size={48} className="text-gray-600 mx-auto mb-4" />
            <p className="text-gray-400 text-sm">No restaurants found</p>
            <p className="text-gray-500 text-xs mt-1">
              Try a different search or enable location
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-gray-500 font-semibold uppercase tracking-wider">
              {restaurants.length} Restaurant{restaurants.length !== 1 ? "s" : ""} Found
            </p>
            <AnimatePresence>
              {restaurants.map((r, i) => (
                <motion.div
                  key={r.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.05 }}
                  onClick={() => navigate(`/r/${r.slug}/table/1`)}
                  className="glass rounded-2xl p-5 flex items-center gap-4 border border-white/5 hover:border-purple-500/30 cursor-pointer transition-all group shadow-lg hover:shadow-purple-500/10"
                >
                  {/* Logo */}
                  <div className="w-14 h-14 rounded-xl bg-gradient-to-tr from-purple-600 to-pink-500 flex items-center justify-center flex-shrink-0 text-2xl shadow-lg">
                    {r.logo_url ? (
                      <img
                        src={r.logo_url}
                        alt={r.name}
                        className="w-full h-full object-cover rounded-xl"
                      />
                    ) : (
                      "🍽️"
                    )}
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <h3 className="text-base font-bold text-white group-hover:text-purple-300 transition-colors truncate">
                      {r.name}
                    </h3>
                    <div className="flex items-center gap-2 mt-1">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border capitalize ${tierBadge(
                          r.plan_tier
                        )}`}
                      >
                        {r.plan_tier}
                      </span>
                      {r.distance_km !== null && r.distance_km !== undefined && (
                        <span className="text-[10px] text-gray-400 flex items-center gap-1">
                          <MapPin size={10} />
                          {r.distance_km} km
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Action */}
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <Sparkles
                      size={16}
                      className="text-purple-400 opacity-0 group-hover:opacity-100 transition-opacity"
                    />
                    <ExternalLink
                      size={16}
                      className="text-gray-500 group-hover:text-purple-400 transition-colors"
                    />
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>

      {/* Back to Home */}
      <div className="text-center pb-8">
        <button
          onClick={() => navigate("/")}
          className="text-xs text-gray-500 hover:text-purple-400 cursor-pointer transition-colors"
        >
          ← Back to MenuVerse Home
        </button>
      </div>
    </div>
  );
}
