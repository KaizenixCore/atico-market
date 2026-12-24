import { Routes, Route, Navigate, Link } from 'react-router-dom';

import { AdminLayout } from './components/layout/AdminLayout';

import { DashboardPage } from './pages/DashboardPage';
import { ProductsPage } from './pages/ProductsPage';
import { BulkProductsPage } from './components/products/bulk/BulkProductsPage';
import { BulkErrorBoundary } from './components/products/bulk/BulkErrorBoundary';
import { NewProductPage } from './pages/NewProductPage';
import { ProductDetailsPage } from './pages/ProductDetailsPage';
import { OrdersPage } from './pages/OrdersPage';
import { OrderDetailPage } from './pages/OrderDetailPage';
import { CustomersPage } from './pages/CustomersPage';
import { CategoriesPage } from './pages/CategoriesPage';
import { BrandsPage } from './pages/BrandsPage';
import { AttributesPage } from './pages/AttributesPage';
import { SpecAttributesPage } from './pages/SpecAttributesPage';
import { SuppliersPage } from './pages/SuppliersPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { SecuritySettingsPage } from './pages/SecuritySettingsPage';
import { HomeBuilderPage } from './pages/HomeBuilderPage';
import { PagesPage } from './pages/content/PagesPage';
import { PageEditorPage } from './components/content/pages/PageEditorPage';
import { BlogPostsPage } from './pages/content/BlogPostsPage';
import { BlogCategoriesPage } from './pages/content/BlogCategoriesPage';
import { BlogPostEditorPage } from './components/content/blog/BlogPostEditorPage';
import { ContentLayout } from './pages/content/ContentLayout';
import { ShippingMethodsPage } from './pages/ShippingMethodsPage';
import { SmsSettingsPage } from './pages/SmsSettingsPage';
import { MaintenancePage } from './pages/MaintenancePage';
import { HeaderFooterSettingsPage } from './pages/HeaderFooterSettingsPage';
import { ModulesPage } from './pages/ModulesPage';
import { LoginPage } from './pages/LoginPage';
import { ChatPreviewPage } from './pages/ChatPreviewPage';
import { ChatLayout, ChatSettingsTab, ChatKbTab, AiSettingsTab, AiSettingsErrorBoundary } from './pages/ChatLayout';
import { ROUTES, routePath } from './lib/routes-paths';

function NotFoundPage() {
  return (
    <div className="min-h-[70vh] flex items-center justify-center p-6" dir="rtl">
      <div className="text-center">
        <div className="mx-auto mb-6 w-20 h-20 rounded-3xl bg-slate-100 flex items-center justify-center text-4xl">
          🔍
        </div>

        <h1 className="text-2xl font-extrabold text-slate-900 mb-2">
          صفحه یافت نشد
        </h1>

        <p className="text-sm text-slate-500 mb-6">
          صفحه‌ای که دنبالش می‌گردید وجود ندارد.
        </p>

        <Link
          to="/"
          className="inline-flex items-center justify-center px-5 py-3 rounded-xl bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700 transition-colors"
        >
          بازگشت به داشبورد
        </Link>
      </div>
    </div>
  );
}

function isAuthenticated() {
  const possibleKeys = [
    'medusa_admin_token',
    'admin_token',
    'auth_token',
    'token',
    'access_token',
    'jwt',
  ];

  return possibleKeys.some((key) => {
    const value = localStorage.getItem(key) || sessionStorage.getItem(key);
    return Boolean(value);
  });
}

function ProtectedRoute({ children }: { children: JSX.Element }) {
  if (!isAuthenticated()) {
    return <Navigate to="/login" replace />;
  }

  return children;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route
        element={
          <ProtectedRoute>
            <AdminLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<DashboardPage />} />

        <Route path="products" element={<ProductsPage />} />
        <Route path="products/bulk" element={<BulkErrorBoundary><BulkProductsPage /></BulkErrorBoundary>} />
        <Route path="products/new" element={<NewProductPage />} />
        <Route path="products/:id" element={<ProductDetailsPage />} />
        <Route path="products/:id/edit" element={<NewProductPage />} />

        <Route path="orders" element={<OrdersPage />} />
        <Route path="orders/:id" element={<OrderDetailPage />} />
        <Route path="customers" element={<CustomersPage />} />
        <Route path="categories" element={<CategoriesPage />} />
        <Route path="brands" element={<BrandsPage />} />
        <Route path="variants" element={<AttributesPage />} />
        <Route path="attributes" element={<Navigate to="/variants" replace />} />
        <Route path="spec-attributes" element={<SpecAttributesPage />} />
        <Route path={routePath(ROUTES.suppliers)} element={<SuppliersPage />} />
        <Route path="reports" element={<ReportsPage />} />

        <Route path="settings" element={<SettingsPage />} />
        <Route path="settings/security" element={<SecuritySettingsPage />} />
        <Route path="settings/shipping-methods" element={<ShippingMethodsPage />} />
        <Route path="settings/sms-settings" element={<SmsSettingsPage />} />
        <Route path="settings/header-footer" element={<HeaderFooterSettingsPage />} />
        <Route path="settings/maintenance" element={<MaintenancePage />} />
        <Route path="modules" element={<ModulesPage />} />
        {/* ATICO-CHAT-P1 — پوستهٔ تب‌های چت و پشتیبانی
            (گفتگوها / تنظیمات / پایگاه دانش) */}
        <Route path="chat-preview" element={<ChatLayout />}>
          <Route index element={<ChatPreviewPage />} />
          <Route path="settings" element={<ChatSettingsTab />} />
          <Route path="kb" element={<ChatKbTab />} />
          <Route path="ai" element={<AiSettingsErrorBoundary><AiSettingsTab /></AiSettingsErrorBoundary>} />
        </Route>
        {/* Content Engine — tabbed layout at /content/* */}
        <Route path="content" element={<ContentLayout />}>
          <Route index element={<Navigate to="/content/home" replace />} />
          <Route path="home" element={<HomeBuilderPage />} />
          <Route path="pages" element={<PagesPage />} />
          <Route path="pages/new" element={<PageEditorPage mode="create" />} />
          <Route path="pages/:id/edit" element={<PageEditorPage mode="edit" />} />
          {/* G48 — Blog: posts list / editor / categories (same tab, sub-nav) */}
          <Route path="blog" element={<BlogPostsPage />} />
          <Route path="blog/new" element={<BlogPostEditorPage mode="create" />} />
          <Route path="blog/:id/edit" element={<BlogPostEditorPage mode="edit" />} />
          <Route path="blog/categories" element={<BlogCategoriesPage />} />
        </Route>
        {/* Fallback امن: مسیر قدیمی فقط به لیست ماژول‌ها (view=telegram) اشاره می‌کند — بدون Component/Lazy */}
        <Route
          path="modules/telegram"
          element={<Navigate to="/modules?view=telegram" replace />}
        />
        {/* مسیر مستقیم مدیریت ترب — مثل تلگرام، فقط هدایت به لیست ماژول‌ها (view=torob) */}
        <Route
          path="modules/torob"
          element={<Navigate to="/modules?view=torob" replace />}
        />

        {/* Legacy direct routes — redirect to /settings/* */}
        <Route path="shipping-methods" element={<Navigate to="/settings/shipping-methods" replace />} />
        <Route path="sms-settings" element={<Navigate to="/settings/sms-settings" replace />} />

        <Route path="404" element={<NotFoundPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}