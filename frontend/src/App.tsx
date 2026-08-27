import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import CustomerLayout from "./layouts/CustomerLayout";
import AdminLayout from "./layouts/AdminLayout";
import TenantCustomerLayout from "./layouts/TenantCustomerLayout";

import LandingPage from "./pages/LandingPage";
import TenantLandingPage from "./pages/TenantLandingPage";
import MenuPage from "./pages/customer/MenuPage";
import CartPage from "./pages/customer/CartPage";
import OrdersPage from "./pages/customer/OrdersPage";
import PayPage from "./pages/customer/PayPage";
import ReviewPage from "./pages/customer/ReviewPage";

import LoginPage from "./pages/admin/LoginPage";
import FloorPlanPage from "./pages/admin/FloorPlanPage";
import KitchenPage from "./pages/admin/KitchenPage";
import PaymentsPage from "./pages/admin/PaymentsPage";
import MenuManagerPage from "./pages/admin/MenuManagerPage";
import AnalyticsDashboardPage from "./pages/admin/AnalyticsDashboardPage";
import CustomerCRMPage from "./pages/admin/CustomerCRMPage";
import SuperAdminLoginPage from "./pages/admin/SuperAdminLoginPage";
import SuperAdminLayout from "./layouts/SuperAdminLayout";
import StaffLoginPage from "./pages/staff/StaffLoginPage";
import StaffMenuEditorPage from "./pages/staff/StaffMenuEditorPage";
import StaffLayout from "./layouts/StaffLayout";
import DiscoverPage from "./pages/DiscoverPage";

import SaaSPlatformLandingPage from "./pages/SaaSPlatformLandingPage";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Root URL: B2B SaaS Restaurant Platform Home Page */}
        <Route path="/" element={<SaaSPlatformLandingPage />} />

        {/* Legacy QR Onboarding redirect to multi-tenant */}
        <Route path="/menu" element={<Navigate to="/r/hot-chill-resto/table/1" replace />} />

        {/* ===== GLOBAL STORE DISCOVERY ===== */}
        <Route path="/discover" element={<DiscoverPage />} />

        {/* ===== TENANT-SCOPED CUSTOMER FLOW ===== */}
        {/* Master QR / Table Landing */}
        <Route path="/r/:slug" element={<TenantLandingPage />} />
        <Route path="/r/:slug/table/:tableId" element={<TenantLandingPage />} />

        {/* Tenant Customer Pages: /r/hot-chill-resto/menu, /cart, etc */}
        <Route path="/r/:slug" element={<TenantCustomerLayout />}>
          <Route path="menu" element={<MenuPage />} />
          <Route path="cart" element={<CartPage />} />
          <Route path="orders" element={<OrdersPage />} />
          <Route path="pay" element={<PayPage />} />
          <Route path="review" element={<ReviewPage />} />
        </Route>

        {/* Legacy Customer Flow redirect */}
        <Route path="/customer/*" element={<Navigate to="/r/hot-chill-resto/table/1" replace />} />

        {/* Admin Login */}
        <Route path="/admin/login" element={<LoginPage />} />

        {/* Admin Dashboard */}
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<FloorPlanPage />} />
          <Route path="kitchen" element={<KitchenPage />} />
          <Route path="payments" element={<PaymentsPage />} />
          <Route path="menu-manager" element={<MenuManagerPage />} />
          <Route path="analytics" element={<AnalyticsDashboardPage />} />
          <Route path="customers" element={<CustomerCRMPage />} />
          <Route path="qr-codes" element={<QRManagementPage />} />
          <Route path="offers" element={<OffersManagementPage />} />
        </Route>

        {/* CEO Super Admin Dashboard */}
        <Route path="/super-admin/login" element={<SuperAdminLoginPage />} />
        <Route path="/super-admin" element={<SuperAdminLayout />}>
          <Route index element={<SuperAdminDashboard />} />
        </Route>

        {/* ===== STAFF LOGIN & MENU EDITOR ===== */}
        <Route path="/staff/login" element={<StaffLoginPage />} />
        <Route path="/staff" element={<StaffLayout />}>
          <Route path="menu-editor" element={<StaffMenuEditorPage />} />
        </Route>

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
