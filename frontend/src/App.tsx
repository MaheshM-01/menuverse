import KDSStationPage from "./pages/admin/KDSStationPage";
import ExpoPassPage from "./pages/admin/ExpoPassPage";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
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
import RecipeBOMPage from "./pages/admin/RecipeBOMPage";
import AnalyticsDashboardPage from "./pages/admin/AnalyticsDashboardPage";
import CustomerCRMPage from "./pages/admin/CustomerCRMPage";
import QRManagementPage from "./pages/admin/QRManagementPage";
import OffersManagementPage from "./pages/admin/OffersManagementPage";
import HotelSettingsPage from "./pages/admin/HotelSettingsPage";
import SuperAdminLoginPage from "./pages/admin/SuperAdminLoginPage";
import SuperAdminLayout from "./layouts/SuperAdminLayout";

import HotelDirectoryPage from "./pages/super-admin/HotelDirectoryPage";
import AddHotelWizard from "./pages/super-admin/AddHotelWizard";
import CEODashboardPage from "./pages/super-admin/CEODashboardPage";
import UserManagementPage from "./pages/super-admin/UserManagementPage";
import PlatformSettingsPage from "./pages/super-admin/PlatformSettingsPage";
import SupportCenterPage from "./pages/super-admin/SupportCenterPage";
import StaffLoginPage from "./pages/staff/StaffLoginPage";
import StaffMenuEditorPage from "./pages/staff/StaffMenuEditorPage";
import StaffLayout from "./layouts/StaffLayout";
import DiscoverPage from "./pages/DiscoverPage";

import SaaSPlatformLandingPage from "./pages/SaaSPlatformLandingPage";
import OfflineBanner from "./components/OfflineBanner";

export default function App() {
  return (
    <BrowserRouter>
      <OfflineBanner />
      <Routes>
        {/* Root URL: B2B SaaS Restaurant Platform Home Page */}
        <Route path="/" element={<SaaSPlatformLandingPage />} />

        {/* Legacy QR Onboarding redirect to multi-tenant discovery */}
        <Route path="/menu" element={<Navigate to="/discover" replace />} />

        {/* ===== GLOBAL STORE DISCOVERY ===== */}
        <Route path="/discover" element={<DiscoverPage />} />

        {/* ===== TENANT-SCOPED CUSTOMER FLOW ===== */}
        {/* Master QR / Table / Signed QR Token Landing */}
        <Route path="/r/:slug" element={<TenantLandingPage />} />
        <Route path="/r/:slug/table/:tableId" element={<TenantLandingPage />} />
        <Route path="/r/:slug/t/:qrToken" element={<TenantLandingPage />} />

        {/* Tenant Customer Pages: /r/:slug/menu, /cart, etc */}
        <Route path="/r/:slug" element={<TenantCustomerLayout />}>
          <Route path="menu" element={<MenuPage />} />
          <Route path="cart" element={<CartPage />} />
          <Route path="orders" element={<OrdersPage />} />
          <Route path="pay" element={<PayPage />} />
          <Route path="entertainment" element={<ReviewPage />} />
          <Route path="review" element={<ReviewPage />} />
        </Route>

        {/* Legacy Customer Flow redirect */}
        <Route path="/customer/*" element={<Navigate to="/discover" replace />} />

        {/* Admin Login */}
        <Route path="/admin/login" element={<LoginPage />} />

        {/* Admin Dashboard */}
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<FloorPlanPage />} />
          <Route path="kitchen" element={<KitchenPage />} />
          <Route path="kds" element={<KDSStationPage />} />
          <Route path="expo" element={<ExpoPassPage />} />
          <Route path="payments" element={<PaymentsPage />} />
          <Route path="menu-manager" element={<MenuManagerPage />} />
          <Route path="recipes" element={<RecipeBOMPage />} />
          <Route path="recipes-bom" element={<Navigate to="/admin/recipes" replace />} />
          <Route path="analytics" element={<AnalyticsDashboardPage />} />
          <Route path="customers" element={<CustomerCRMPage />} />
          <Route path="qr-codes" element={<QRManagementPage />} />
          <Route path="qr-management" element={<Navigate to="/admin/qr-codes" replace />} />
          <Route path="offers" element={<OffersManagementPage />} />
          <Route path="settings" element={<HotelSettingsPage />} />
        </Route>

        {/* CEO Super Admin Portal */}
        <Route path="/super-admin/login" element={<SuperAdminLoginPage />} />
        <Route path="/super-admin" element={<SuperAdminLayout />}>
          <Route index element={<CEODashboardPage />} />
          <Route path="analytics" element={<CEODashboardPage />} />
          <Route path="hotels" element={<HotelDirectoryPage />} />
          <Route path="users" element={<UserManagementPage />} />
          <Route path="settings" element={<PlatformSettingsPage />} />
          <Route path="support" element={<SupportCenterPage />} />
          <Route path="add-hotel" element={<AddHotelWizard />} />
        </Route>

        {/* ===== STAFF PORTAL ===== */}
        <Route path="/staff/login" element={<StaffLoginPage />} />
        <Route path="/staff" element={<StaffLayout />}>
          <Route index element={<FloorPlanPage theme="emerald" />} />
          <Route path="kitchen" element={<KitchenPage theme="emerald" />} />
          <Route path="payments" element={<PaymentsPage theme="emerald" />} />
          <Route path="menu-manager" element={<MenuManagerPage theme="emerald" />} />
          <Route path="qr-codes" element={<QRManagementPage theme="emerald" />} />
          <Route path="offers" element={<OffersManagementPage theme="emerald" />} />
          <Route path="menu-editor" element={<Navigate to="/staff/menu-manager" replace />} />
        </Route>

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
