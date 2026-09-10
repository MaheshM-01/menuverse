import { useEffect } from "react";
import { Outlet, useParams, useNavigate, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import {
  UtensilsCrossed,
  ShoppingCart,
  ClipboardList,
  CreditCard,
  Gamepad2,
  LogOut,
  Plus,
  Compass,
} from "lucide-react";
import { useSessionStore } from "../store/session-store";
import { useOrderStore } from "../store/order-store";
import { useCartStore } from "../store/cart-store";
import LanguageSwitcher from "../components/LanguageSwitcher";

const navItems = [
  { id: "menu", label: "Menu", icon: UtensilsCrossed, path: "menu" },
  { id: "cart", label: "Cart", icon: ShoppingCart, path: "cart" },
  { id: "orders", label: "Orders", icon: ClipboardList, path: "orders" },
  { id: "pay", label: "Pay", icon: CreditCard, path: "pay" },
  { id: "entertainment", label: "Entertainment Hub", icon: Gamepad2, path: "entertainment" },
];

export default function TenantCustomerLayout() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { isRegistered, tenant_slug, tenant_name, name, table_id, destination, clearSession } =
    useSessionStore();
  const { items } = useCartStore();

  useEffect(() => {
    if (slug) {
      useCartStore.getState().setTenantSlug(slug);
      useOrderStore.getState().setTenantSlug(slug);
    }
  }, [slug]);

  useEffect(() => {
    if (!isRegistered || tenant_slug !== slug) {
      if (!pathname.includes("/table/")) {
        navigate(`/r/${slug}`, { replace: true });
      }
    }
  }, [isRegistered, tenant_slug, slug, navigate, pathname]);

  const activeTab =
    navItems.find(
      (item) =>
        pathname.endsWith(`/${item.path}`) ||
        (item.id === "entertainment" && pathname.endsWith("/review"))
    )?.id || "menu";
  const cartCount = items.length;

  const handleLogout = () => {
    clearSession();
    useOrderStore.getState().clearOrder();
    useCartStore.getState().clearCart();
    try {
      localStorage.removeItem("restaurant_customer_session");
      localStorage.removeItem("restaurant_active_order");
      localStorage.removeItem("shopping-cart-storage");
    } catch {
      // Ignore
    }
    navigate(`/r/${slug}`, { replace: true });
  };

  return (
    <div style={{ minHeight: "100dvh", display: "flex", flexDirection: "column", background: "#FDFBF7", fontFamily: "'Inter', sans-serif" }}>
      {/* Top Header — Tenant Branded */}
      <header
        style={{
          position: "sticky",
          top: 0,
          zIndex: 30,
          background: "rgba(253, 251, 247, 0.95)",
          backdropFilter: "blur(10px)",
          borderBottom: "1px solid #E5E0D5",
          boxShadow: "0 2px 10px rgba(0,0,0,0.03)",
        }}
      >
        <div style={{ padding: "0.75rem 1.25rem", display: "flex", alignItems: "center", justifyContent: "space-between", maxWidth: "640px", margin: "0 auto" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: "10px",
                background: "linear-gradient(135deg, #B8962E, #967822)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "1.1rem",
                color: "#FFFFFF",
                boxShadow: "0 2px 8px rgba(184, 150, 46, 0.3)",
              }}
            >
              👑
            </div>
            <div>
              <h1
                style={{
                  fontFamily: "'Playfair Display', Georgia, serif",
                  fontSize: "1rem",
                  fontWeight: 700,
                  color: "#1A1A1A",
                  margin: 0,
                  lineHeight: 1.2,
                }}
              >
                {tenant_name || slug || "Restaurant"}
              </h1>
              <p style={{ fontSize: "0.7rem", color: "#6B6B6B", margin: "2px 0 0" }}>
                {name ? `Welcome ${name}` : "Guest"}
                {destination ? ` • 🛏️ ${destination}` : table_id ? ` • Table #${table_id}` : ""}
              </p>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <LanguageSwitcher />
            <button
              onClick={handleLogout}
              style={{
                padding: "0.4rem 0.6rem",
                borderRadius: "8px",
                border: "1px solid #E5E0D5",
                background: "#FFFFFF",
                color: "#DC2626",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
              title="End Session"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </header>

      {/* Main Outlet */}
      <main style={{ flex: 1, overflowY: "auto", paddingBottom: "6rem" }}>
        <Outlet />
      </main>

      {/* FAB (+) */}
      {/* Discover FAB — navigates to global restaurant discovery */}
      <motion.button
        onClick={() => navigate("/discover")}
        whileHover={{ scale: 1.06 }}
        whileTap={{ scale: 0.94 }}
        style={{
          position: "fixed",
          bottom: "5rem",
          left: "1.25rem",
          zIndex: 50,
          display: "flex",
          alignItems: "center",
          gap: "0.35rem",
          padding: "0.55rem 0.9rem",
          borderRadius: "20px",
          background: "linear-gradient(135deg, #B8962E 0%, #D4AF37 100%)",
          color: "#FFFFFF",
          fontWeight: 700,
          fontSize: "0.75rem",
          fontFamily: "'Inter', sans-serif",
          boxShadow: "0 4px 16px rgba(184, 150, 46, 0.35)",
          border: "none",
          cursor: "pointer",
        }}
      >
        <Compass size={16} />
        Discover
      </motion.button>

      {/* Quick Add to Menu FAB */}
      <motion.button
        onClick={() => navigate(`/r/${slug}/menu`)}
        whileHover={{ scale: 1.08 }}
        whileTap={{ scale: 0.92 }}
        style={{
          position: "fixed",
          bottom: "5rem",
          right: "1.25rem",
          zIndex: 50,
          width: "52px",
          height: "52px",
          borderRadius: "50%",
          background: "linear-gradient(135deg, #B8962E 0%, #967822 100%)",
          color: "#FFFFFF",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          boxShadow: "0 6px 20px rgba(184, 150, 46, 0.4)",
          border: "none",
          cursor: "pointer",
        }}
      >
        <Plus size={26} strokeWidth={2.5} />
      </motion.button>

      {/* Bottom Nav */}
      <nav
        style={{
          position: "fixed",
          bottom: 0,
          left: 0,
          right: 0,
          zIndex: 30,
          background: "rgba(253, 251, 247, 0.95)",
          backdropFilter: "blur(12px)",
          borderTop: "1px solid #E5E0D5",
          boxShadow: "0 -4px 16px rgba(0,0,0,0.04)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-around", padding: "0.5rem 0.5rem", maxWidth: "540px", margin: "0 auto" }}>
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => navigate(`/r/${slug}/${item.path}`)}
                style={{
                  position: "relative",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: "0.2rem",
                  padding: "0.4rem 0.75rem",
                  borderRadius: "10px",
                  border: "none",
                  background: isActive ? "rgba(184, 150, 46, 0.12)" : "transparent",
                  color: isActive ? "#B8962E" : "#6B6B6B",
                  cursor: "pointer",
                  transition: "all 0.15s ease-in-out",
                }}
              >
                <div style={{ position: "relative" }}>
                  <Icon size={20} strokeWidth={isActive ? 2.2 : 1.8} />
                  {item.id === "cart" && cartCount > 0 && (
                    <motion.span
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      style={{
                        position: "absolute",
                        top: "-6px",
                        right: "-10px",
                        width: "18px",
                        height: "18px",
                        borderRadius: "50%",
                        background: "#B8962E",
                        color: "#FFFFFF",
                        fontSize: "0.65rem",
                        fontWeight: 800,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        border: "2px solid #FDFBF7",
                      }}
                    >
                      {cartCount}
                    </motion.span>
                  )}
                </div>
                <span style={{ fontSize: "0.65rem", fontWeight: isActive ? 700 : 500 }}>
                  {item.label}
                </span>
                {isActive && (
                  <motion.div
                    layoutId="tenantActiveTab"
                    style={{
                      position: "absolute",
                      bottom: "-2px",
                      width: "20px",
                      height: "3px",
                      borderRadius: "2px",
                      background: "#B8962E",
                    }}
                    transition={{ type: "spring", stiffness: 400, damping: 30 }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
