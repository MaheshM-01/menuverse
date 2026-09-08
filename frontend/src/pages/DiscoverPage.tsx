/**
 * DiscoverPage — Premium Restaurant Discovery with Interactive Map.
 * Public page at /discover — no auth required.
 * L'Architecture Luxury Light Theme — split-panel map + restaurant list.
 * ISOLATED PAGE — Does NOT modify any existing page.
 */

import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import {
  Search,
  MapPin,
  Navigation,
  Star,
  ChefHat,
  Loader2,
  ArrowRight,
  Flame,
  Trophy,
  Tag,
  X,
  Phone,
  Clock,
  Compass,
} from "lucide-react";
import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import L from "leaflet";
import { getApiHost } from "../lib/api";

// ────────────────── Types ──────────────────
interface Restaurant {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  currency: string;
  plan_tier: string;
  latitude: number | null;
  longitude: number | null;
  address: string | null;
  avg_rating: number;
  total_reviews: number;
  cuisine_tags: string;
  active_offers_count: number;
  offers_summary: string[];
  menu_url: string;
  distance_km: number | null;
}

type SortTab = "top_rated" | "best_deals" | "nearest";

// ────────────────── Custom Gold Map Marker ──────────────────
const createGoldIcon = (isSelected: boolean) => {
  const size = isSelected ? 40 : 30;
  return L.divIcon({
    className: "custom-gold-marker",
    html: `<div style="
      width: ${size}px; height: ${size}px;
      background: ${isSelected ? "linear-gradient(135deg, #B8962E, #D4AF37)" : "linear-gradient(135deg, #B8962E, #C4A43A)"};
      border: 3px solid #FFFFFF;
      border-radius: 50% 50% 50% 0;
      transform: rotate(-45deg);
      box-shadow: 0 4px 12px rgba(184,150,46,${isSelected ? "0.6" : "0.3"});
      display: flex; align-items: center; justify-content: center;
      transition: all 0.3s ease;
    "><div style="
      transform: rotate(45deg);
      font-size: ${isSelected ? "16px" : "12px"};
    ">🍽️</div></div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size],
    popupAnchor: [0, -size],
  });
};

// ────────────────── Map Recenter Component ──────────────────
function MapRecenter({ lat, lon, zoom }: { lat: number; lon: number; zoom: number }) {
  const map = useMap();
  useEffect(() => {
    map.flyTo([lat, lon], zoom, { duration: 1.2 });
  }, [lat, lon, zoom, map]);
  return null;
}

// ────────────────── Star Rating Component ──────────────────
function StarRating({ rating, reviews }: { rating: number; reviews: number }) {
  const stars = [];
  for (let i = 1; i <= 5; i++) {
    stars.push(
      <Star
        key={i}
        size={12}
        fill={i <= Math.round(rating) ? "#B8962E" : "none"}
        stroke={i <= Math.round(rating) ? "#B8962E" : "#C4B99A"}
        style={{ marginRight: 1 }}
      />
    );
  }
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
      {stars}
      <span style={{ fontSize: "0.7rem", color: "#8A7D65", fontWeight: 600 }}>
        {rating.toFixed(1)}
      </span>
      <span style={{ fontSize: "0.65rem", color: "#A89F8E" }}>
        ({reviews})
      </span>
    </div>
  );
}

// ════════════════════════════════════════════════════════════
// MAIN COMPONENT
// ════════════════════════════════════════════════════════════
export default function DiscoverPage() {
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<SortTab>("top_rated");
  const [userLocation, setUserLocation] = useState<{ lat: number; lon: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [selectedRestaurant, setSelectedRestaurant] = useState<string | null>(null);
  const [mapCenter, setMapCenter] = useState({ lat: 11.1271, lon: 78.6569, zoom: 7 }); // Tamil Nadu default
  const listRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const navigate = useNavigate();

  // ── Fetch restaurants ──
  const fetchRestaurants = useCallback(
    async (search?: string, sortBy?: string, lat?: number, lon?: number) => {
      setLoading(true);
      try {
        let url = `${getApiHost()}/api/v1/discover/restaurants?limit=30&sort_by=${sortBy || activeTab}`;
        if (search) url += `&search=${encodeURIComponent(search)}`;
        if (lat !== undefined && lon !== undefined) {
          url += `&lat=${lat}&lon=${lon}&radius_km=500`;
        }
        const res = await fetch(url);
        const data = await res.json();
        setRestaurants(data.restaurants || []);
      } catch {
        setRestaurants([]);
      } finally {
        setLoading(false);
      }
    },
    [activeTab]
  );

  // Initial fetch
  useEffect(() => {
    fetchRestaurants(undefined, activeTab, userLocation?.lat, userLocation?.lon);
  }, [activeTab, userLocation]);

  // Search debounce
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchRestaurants(
        searchQuery || undefined,
        activeTab,
        userLocation?.lat,
        userLocation?.lon
      );
    }, 350);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Get user location
  const handleLocateMe = () => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const loc = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        setUserLocation(loc);
        setMapCenter({ ...loc, zoom: 12 });
        setLocating(false);
        setActiveTab("nearest");
      },
      () => setLocating(false),
      { enableHighAccuracy: true }
    );
  };

  // Select restaurant — highlight on map + scroll card into view
  const handleSelectRestaurant = (id: string) => {
    setSelectedRestaurant(id);
    const r = restaurants.find((x) => x.id === id);
    if (r?.latitude && r?.longitude) {
      setMapCenter({ lat: r.latitude, lon: r.longitude, zoom: 15 });
    }
    // Scroll card into view
    const cardEl = cardRefs.current.get(id);
    if (cardEl) {
      cardEl.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  // Navigate to restaurant
  const handleVisitRestaurant = (slug: string) => {
    navigate(`/r/${slug}`);
  };

  // ── Filter tabs config ──
  const tabs: { id: SortTab; label: string; icon: React.ReactNode }[] = [
    { id: "top_rated", label: "Top Rated", icon: <Trophy size={14} /> },
    { id: "best_deals", label: "Best Deals", icon: <Flame size={14} /> },
    { id: "nearest", label: "Nearest", icon: <Compass size={14} /> },
  ];

  // Restaurants with valid coordinates for map
  const mappableRestaurants = restaurants.filter((r) => r.latitude && r.longitude);

  return (
    <div
      style={{
        minHeight: "100dvh",
        background: "#FDFBF7",
        fontFamily: "'Inter', sans-serif",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* ═══════ HEADER ═══════ */}
      <header
        style={{
          position: "sticky",
          top: 0,
          zIndex: 1000,
          background: "rgba(253, 251, 247, 0.97)",
          backdropFilter: "blur(12px)",
          borderBottom: "1px solid #E5E0D5",
          boxShadow: "0 2px 16px rgba(0,0,0,0.04)",
        }}
      >
        <div style={{ maxWidth: "1400px", margin: "0 auto", padding: "0.75rem 1.25rem" }}>
          {/* Logo + Title */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "0.75rem" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
              <button
                onClick={() => navigate("/")}
                style={{
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  fontSize: "1.4rem",
                  padding: 0,
                }}
              >
                ←
              </button>
              <div>
                <h1
                  style={{
                    fontFamily: "'Playfair Display', serif",
                    fontSize: "1.3rem",
                    fontWeight: 700,
                    color: "#1a1a1a",
                    margin: 0,
                    lineHeight: 1.2,
                  }}
                >
                  Discover Restaurants
                </h1>
                <p style={{ fontSize: "0.7rem", color: "#8A7D65", margin: 0, marginTop: 2 }}>
                  {restaurants.length} restaurants available
                  {userLocation && " near you"}
                </p>
              </div>
            </div>

            {/* Near Me Button */}
            <motion.button
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              onClick={handleLocateMe}
              disabled={locating}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.4rem",
                padding: "0.5rem 0.85rem",
                borderRadius: "12px",
                border: userLocation ? "2px solid #B8962E" : "1px solid #E5E0D5",
                background: userLocation ? "linear-gradient(135deg, #FAF3E3, #FFF9EC)" : "#FFFFFF",
                color: userLocation ? "#B8962E" : "#555",
                fontWeight: 600,
                fontSize: "0.75rem",
                cursor: "pointer",
                boxShadow: userLocation ? "0 2px 10px rgba(184,150,46,0.2)" : "none",
              }}
            >
              {locating ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Navigation size={14} fill={userLocation ? "#B8962E" : "none"} />
              )}
              {userLocation ? "Located" : "Near Me"}
            </motion.button>
          </div>

          {/* Search Bar */}
          <div
            style={{
              position: "relative",
              marginBottom: "0.6rem",
            }}
          >
            <Search
              size={16}
              style={{
                position: "absolute",
                left: "14px",
                top: "50%",
                transform: "translateY(-50%)",
                color: "#A89F8E",
              }}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, cuisine, or location..."
              style={{
                width: "100%",
                padding: "0.7rem 2.5rem 0.7rem 2.5rem",
                borderRadius: "14px",
                border: "1px solid #E5E0D5",
                background: "#FFFFFF",
                fontSize: "0.82rem",
                color: "#333",
                outline: "none",
                fontFamily: "'Inter', sans-serif",
                boxShadow: "0 1px 4px rgba(0,0,0,0.04)",
                boxSizing: "border-box",
              }}
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                style={{
                  position: "absolute",
                  right: "12px",
                  top: "50%",
                  transform: "translateY(-50%)",
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  color: "#999",
                  padding: 0,
                }}
              >
                <X size={16} />
              </button>
            )}
          </div>

          {/* Filter Tabs */}
          <div style={{ display: "flex", gap: "0.5rem" }}>
            {tabs.map((tab) => (
              <motion.button
                key={tab.id}
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => setActiveTab(tab.id)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.35rem",
                  padding: "0.4rem 0.85rem",
                  borderRadius: "20px",
                  border: activeTab === tab.id ? "2px solid #B8962E" : "1px solid #E5E0D5",
                  background:
                    activeTab === tab.id
                      ? "linear-gradient(135deg, #B8962E, #D4AF37)"
                      : "#FFFFFF",
                  color: activeTab === tab.id ? "#FFFFFF" : "#6B6152",
                  fontWeight: 600,
                  fontSize: "0.72rem",
                  cursor: "pointer",
                  transition: "all 0.25s ease",
                  boxShadow: activeTab === tab.id ? "0 2px 10px rgba(184,150,46,0.25)" : "none",
                }}
              >
                {tab.icon}
                {tab.label}
              </motion.button>
            ))}
          </div>
        </div>
      </header>

      {/* ═══════ MAIN CONTENT: Map + List Split Panel ═══════ */}
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "row",
          overflow: "hidden",
        }}
        className="discover-split-panel"
      >
        {/* ── LEFT: Interactive Map ── */}
        <div
          style={{
            flex: "0 0 55%",
            position: "relative",
            minHeight: "400px",
          }}
          className="discover-map-panel"
        >
          <MapContainer
            center={[mapCenter.lat, mapCenter.lon]}
            zoom={mapCenter.zoom}
            style={{ width: "100%", height: "100%" }}
            zoomControl={true}
            scrollWheelZoom={true}
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <MapRecenter lat={mapCenter.lat} lon={mapCenter.lon} zoom={mapCenter.zoom} />

            {/* User Location Marker */}
            {userLocation && (
              <Marker
                position={[userLocation.lat, userLocation.lon]}
                icon={L.divIcon({
                  className: "user-location-pin",
                  html: `<div style="
                    width: 20px; height: 20px;
                    background: #4F46E5;
                    border: 3px solid #FFFFFF;
                    border-radius: 50%;
                    box-shadow: 0 0 0 6px rgba(79,70,229,0.2), 0 2px 8px rgba(0,0,0,0.2);
                    animation: pulse-ring 2s ease-out infinite;
                  "></div>`,
                  iconSize: [20, 20],
                  iconAnchor: [10, 10],
                })}
              >
                <Popup>
                  <div style={{ fontFamily: "'Inter', sans-serif", textAlign: "center" }}>
                    <strong>Your Location</strong>
                  </div>
                </Popup>
              </Marker>
            )}

            {/* Restaurant Markers */}
            {mappableRestaurants.map((r) => (
              <Marker
                key={r.id}
                position={[r.latitude!, r.longitude!]}
                icon={createGoldIcon(selectedRestaurant === r.id)}
                eventHandlers={{
                  click: () => handleSelectRestaurant(r.id),
                }}
              >
                <Popup>
                  <div
                    style={{
                      fontFamily: "'Inter', sans-serif",
                      minWidth: "180px",
                      padding: "4px",
                    }}
                  >
                    <h4
                      style={{
                        margin: "0 0 4px 0",
                        fontFamily: "'Playfair Display', serif",
                        fontSize: "0.9rem",
                        color: "#1a1a1a",
                      }}
                    >
                      {r.name}
                    </h4>
                    <div style={{ display: "flex", alignItems: "center", gap: "4px", marginBottom: "4px" }}>
                      <Star size={12} fill="#B8962E" stroke="#B8962E" />
                      <span style={{ fontSize: "0.75rem", fontWeight: 600, color: "#333" }}>
                        {r.avg_rating.toFixed(1)}
                      </span>
                      <span style={{ fontSize: "0.7rem", color: "#888" }}>
                        ({r.total_reviews} reviews)
                      </span>
                    </div>
                    {r.address && (
                      <p style={{ fontSize: "0.7rem", color: "#666", margin: "0 0 6px 0", lineHeight: 1.3 }}>
                        {r.address.length > 60 ? r.address.slice(0, 60) + "..." : r.address}
                      </p>
                    )}
                    {r.active_offers_count > 0 && (
                      <div
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "3px",
                          background: "#FAF3E3",
                          border: "1px solid #E8D9A6",
                          borderRadius: "6px",
                          padding: "2px 6px",
                          fontSize: "0.65rem",
                          color: "#B8962E",
                          fontWeight: 600,
                          marginBottom: "6px",
                        }}
                      >
                        <Tag size={10} />
                        {r.active_offers_count} offer{r.active_offers_count !== 1 ? "s" : ""}
                      </div>
                    )}
                    <br />
                    <button
                      onClick={() => handleVisitRestaurant(r.slug)}
                      style={{
                        marginTop: "4px",
                        padding: "5px 12px",
                        borderRadius: "8px",
                        background: "linear-gradient(135deg, #B8962E, #D4AF37)",
                        color: "#FFFFFF",
                        fontWeight: 600,
                        fontSize: "0.72rem",
                        border: "none",
                        cursor: "pointer",
                        width: "100%",
                      }}
                    >
                      Visit Restaurant →
                    </button>
                  </div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>

          {/* Map Overlay: Restaurant Count Badge */}
          <div
            style={{
              position: "absolute",
              top: "12px",
              left: "12px",
              zIndex: 500,
              background: "rgba(253, 251, 247, 0.95)",
              backdropFilter: "blur(8px)",
              borderRadius: "12px",
              padding: "0.4rem 0.75rem",
              boxShadow: "0 2px 10px rgba(0,0,0,0.1)",
              border: "1px solid #E5E0D5",
              display: "flex",
              alignItems: "center",
              gap: "0.4rem",
            }}
          >
            <MapPin size={14} style={{ color: "#B8962E" }} />
            <span style={{ fontSize: "0.72rem", fontWeight: 700, color: "#333" }}>
              {mappableRestaurants.length} on map
            </span>
          </div>
        </div>

        {/* ── RIGHT: Restaurant List ── */}
        <div
          ref={listRef}
          style={{
            flex: "0 0 45%",
            overflowY: "auto",
            padding: "1.25rem",
            background: "#F9F6F0",
          }}
          className="discover-list-panel"
        >
          {loading ? (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                padding: "4rem 1rem",
                gap: "1rem",
              }}
            >
              <Loader2 size={36} style={{ color: "#B8962E", animation: "spin 1s linear infinite" }} />
              <p style={{ fontSize: "0.85rem", color: "#8A7D65" }}>Discovering restaurants...</p>
            </div>
          ) : restaurants.length === 0 ? (
            <div style={{ textAlign: "center", padding: "4rem 1.5rem" }}>
              <ChefHat size={56} style={{ color: "#D1C9B8", margin: "0 auto 1rem" }} />
              <h3
                style={{
                  fontFamily: "'Playfair Display', serif",
                  fontSize: "1.2rem",
                  color: "#555",
                  marginBottom: "0.5rem",
                }}
              >
                No restaurants found
              </h3>
              <p style={{ fontSize: "0.8rem", color: "#888" }}>
                Try a different search or enable location
              </p>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
              {/* Results Count */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: "0.25rem",
                }}
              >
                <p
                  style={{
                    fontSize: "0.7rem",
                    fontWeight: 700,
                    color: "#8A7D65",
                    textTransform: "uppercase",
                    letterSpacing: "0.08em",
                    margin: 0,
                  }}
                >
                  {restaurants.length} Restaurant{restaurants.length !== 1 ? "s" : ""}
                  {activeTab === "best_deals" && " with deals"}
                  {activeTab === "nearest" && userLocation && " nearby"}
                </p>
              </div>

              {/* Restaurant Cards */}
              <AnimatePresence mode="popLayout">
                {restaurants.map((r, i) => (
                  <motion.div
                    key={r.id}
                    ref={(el) => {
                      if (el) cardRefs.current.set(r.id, el);
                    }}
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ delay: i * 0.04, duration: 0.3 }}
                    onClick={() => handleSelectRestaurant(r.id)}
                    style={{
                      background: selectedRestaurant === r.id ? "#FFFDF5" : "#FFFFFF",
                      borderRadius: "16px",
                      border: selectedRestaurant === r.id ? "2px solid #B8962E" : "1px solid #E5E0D5",
                      padding: "1rem",
                      cursor: "pointer",
                      transition: "all 0.25s ease",
                      boxShadow: selectedRestaurant === r.id
                        ? "0 4px 20px rgba(184,150,46,0.15)"
                        : "0 1px 6px rgba(0,0,0,0.04)",
                    }}
                  >
                    <div style={{ display: "flex", gap: "0.85rem" }}>
                      {/* Logo */}
                      <div
                        style={{
                          width: 56,
                          height: 56,
                          borderRadius: "14px",
                          background: r.logo_url
                            ? `url(${r.logo_url}) center/cover no-repeat`
                            : "linear-gradient(135deg, #B8962E, #D4AF37)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                          fontSize: r.logo_url ? 0 : "1.5rem",
                          boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
                        }}
                      >
                        {!r.logo_url && "🍽️"}
                      </div>

                      {/* Info */}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "0.5rem" }}>
                          <h3
                            style={{
                              fontFamily: "'Playfair Display', serif",
                              fontSize: "0.95rem",
                              fontWeight: 700,
                              color: "#1a1a1a",
                              margin: 0,
                              lineHeight: 1.3,
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {r.name}
                          </h3>
                          <motion.button
                            whileHover={{ scale: 1.08 }}
                            whileTap={{ scale: 0.95 }}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleVisitRestaurant(r.slug);
                            }}
                            style={{
                              flexShrink: 0,
                              width: 32,
                              height: 32,
                              borderRadius: "10px",
                              background: "linear-gradient(135deg, #B8962E, #D4AF37)",
                              border: "none",
                              color: "#FFFFFF",
                              cursor: "pointer",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              boxShadow: "0 2px 8px rgba(184,150,46,0.3)",
                            }}
                          >
                            <ArrowRight size={16} />
                          </motion.button>
                        </div>

                        {/* Rating + Distance */}
                        <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", marginTop: "0.3rem" }}>
                          <StarRating rating={r.avg_rating} reviews={r.total_reviews} />
                          {r.distance_km !== null && r.distance_km !== undefined && (
                            <span
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "3px",
                                fontSize: "0.68rem",
                                color: "#6B6152",
                                fontWeight: 600,
                                background: "#F5F0E6",
                                padding: "2px 6px",
                                borderRadius: "6px",
                              }}
                            >
                              <MapPin size={10} />
                              {r.distance_km} km
                            </span>
                          )}
                        </div>

                        {/* Address */}
                        {r.address && (
                          <p
                            style={{
                              fontSize: "0.7rem",
                              color: "#888",
                              margin: "0.3rem 0 0 0",
                              lineHeight: 1.3,
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            <MapPin size={10} style={{ display: "inline", verticalAlign: "middle", marginRight: 3 }} />
                            {r.address}
                          </p>
                        )}

                        {/* Cuisine Tags */}
                        {r.cuisine_tags && (
                          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem", marginTop: "0.4rem" }}>
                            {r.cuisine_tags.split(",").slice(0, 3).map((tag, j) => (
                              <span
                                key={j}
                                style={{
                                  fontSize: "0.62rem",
                                  color: "#8A7D65",
                                  background: "#F5F0E6",
                                  borderRadius: "6px",
                                  padding: "2px 6px",
                                  fontWeight: 500,
                                }}
                              >
                                {tag.trim()}
                              </span>
                            ))}
                          </div>
                        )}

                        {/* Offers Pills */}
                        {r.active_offers_count > 0 && r.offers_summary.length > 0 && (
                          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem", marginTop: "0.45rem" }}>
                            {r.offers_summary.map((offer, j) => (
                              <span
                                key={j}
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "3px",
                                  fontSize: "0.62rem",
                                  fontWeight: 700,
                                  color: "#B8962E",
                                  background: "linear-gradient(135deg, #FFF9EC, #FAF3E3)",
                                  border: "1px solid #E8D9A6",
                                  borderRadius: "8px",
                                  padding: "3px 7px",
                                }}
                              >
                                <Tag size={9} />
                                {offer}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          )}

          {/* Footer */}
          <div style={{ textAlign: "center", padding: "2rem 0 1rem" }}>
            <button
              onClick={() => navigate("/")}
              style={{
                background: "none",
                border: "none",
                cursor: "pointer",
                fontSize: "0.72rem",
                color: "#A89F8E",
                fontWeight: 500,
              }}
            >
              ← Back to MenuKit Home
            </button>
          </div>
        </div>
      </div>

      {/* ═══════ RESPONSIVE CSS ═══════ */}
      <style>{`
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
        @keyframes pulse-ring {
          0% { box-shadow: 0 0 0 6px rgba(79,70,229,0.2), 0 2px 8px rgba(0,0,0,0.2); }
          50% { box-shadow: 0 0 0 14px rgba(79,70,229,0.05), 0 2px 8px rgba(0,0,0,0.2); }
          100% { box-shadow: 0 0 0 6px rgba(79,70,229,0.2), 0 2px 8px rgba(0,0,0,0.2); }
        }

        /* Fix Leaflet z-index conflicts */
        .leaflet-container {
          z-index: 1 !important;
        }
        .leaflet-pane {
          z-index: 1 !important;
        }
        .leaflet-top, .leaflet-bottom {
          z-index: 499 !important;
        }
        .leaflet-popup {
          z-index: 500 !important;
        }

        /* Custom marker styles */
        .custom-gold-marker {
          background: transparent !important;
          border: none !important;
        }
        .user-location-pin {
          background: transparent !important;
          border: none !important;
        }

        /* Mobile responsive: stack panels */
        @media (max-width: 768px) {
          .discover-split-panel {
            flex-direction: column !important;
          }
          .discover-map-panel {
            flex: 0 0 45vh !important;
            min-height: 280px !important;
          }
          .discover-list-panel {
            flex: 1 1 auto !important;
            max-height: unset !important;
          }
        }

        /* Scrollbar styling */
        .discover-list-panel::-webkit-scrollbar {
          width: 5px;
        }
        .discover-list-panel::-webkit-scrollbar-track {
          background: transparent;
        }
        .discover-list-panel::-webkit-scrollbar-thumb {
          background: #D1C9B8;
          border-radius: 10px;
        }

        /* Leaflet popup custom styles */
        .leaflet-popup-content-wrapper {
          border-radius: 14px !important;
          box-shadow: 0 4px 20px rgba(0,0,0,0.12) !important;
          border: 1px solid #E5E0D5 !important;
        }
        .leaflet-popup-tip {
          border-top-color: #FFFFFF !important;
        }
      `}</style>
    </div>
  );
}
