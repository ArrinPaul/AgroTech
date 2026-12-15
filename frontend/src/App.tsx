import { BrowserRouter, Routes, Route, Navigate, Outlet } from "react-router-dom";
import { useAuth, useClerk } from "@clerk/clerk-react";
import { useConvexAuth, useQuery } from "convex/react";
import { lazy, Suspense, useEffect, useState, type ReactElement } from "react";
import { api } from "../../convex/_generated/api";
import { OrganizationProvider } from "./contexts/OrganizationContext";
import { DataProvider } from "./contexts/ConvexDataContext";
import { ToastProvider } from "./components/Toast";
import ErrorBoundary from "./components/ErrorBoundary";
import { BRAND } from "./config/brand";
import MainLayout from "./layouts/MainLayout";
const DashboardPage = lazy(() => import("./pages/DashboardPage"));
const WarehousesPage = lazy(() => import("./pages/WarehousesPage"));
const ItemsPage = lazy(() => import("./pages/ItemsPage"));
const ItemDetailPage = lazy(() => import("./pages/ItemDetailPage"));
const ResourcesPage = lazy(() => import("./pages/ResourcesPage"));
const AllocationsPage = lazy(() => import("./pages/AllocationsPage"));
const AllocationDetailPage = lazy(() => import("./pages/AllocationDetailPage"));
const LotsPage = lazy(() => import("./pages/LotsPage"));
const SalesOrdersPage = lazy(() => import("./pages/SalesOrdersPage"));
const CycleCountsPage = lazy(() => import("./pages/CycleCountsPage"));
const WorkOrdersPage = lazy(() => import("./pages/WorkOrdersPage"));
const AIInsightsPage = lazy(() => import("./pages/AIInsightsPage"));
const AuditLogPage = lazy(() => import("./pages/AuditLogPage"));
const ReportsPage = lazy(() => import("./pages/ReportsPage"));
import LoginPage from "./pages/LoginPage";
import SignUpPage from "./pages/SignUpPage";
import LandingPage from "./pages/LandingPage";
import NotFoundPage from "./pages/NotFoundPage";
import UnauthorizedPage from "./pages/UnauthorizedPage";
const TeamPage = lazy(() => import("./pages/TeamPage"));
const CustomFieldsPage = lazy(() => import("./pages/CustomFieldsPage"));

function LoadingFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: "var(--bg-primary)" }}>
      <div className="flex flex-col items-center gap-3">
        <div className="w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
        <span className="text-xs text-[var(--text-muted)] font-medium">Loading {BRAND.name}...</span>
      </div>
    </div>
  );
}

function PageFallback() {
  return (
    <div className="flex items-center justify-center py-24" role="status" aria-label="Loading page">
      <div className="w-6 h-6 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

// Route-level code splitting: charts and PDF code only load when a page needs them.
function page(element: ReactElement) {
  return <Suspense fallback={<PageFallback />}>{element}</Suspense>;
}

function AuthSetupError() {
  const { signOut } = useClerk();
  return (
    <div className="min-h-screen flex items-center justify-center p-6" style={{ background: "var(--bg-primary)" }}>
      <div className="card max-w-lg p-8 space-y-4">
        <h1 className="text-xl font-display font-bold text-[var(--text-primary)]">Can't connect your account to the database</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          You're signed in with Clerk, but the Convex backend did not accept your session token. This is a setup issue:
        </p>
        <ol className="text-sm text-[var(--text-secondary)] list-decimal pl-5 space-y-1">
          <li>In the Clerk dashboard, create a JWT template named <code>convex</code> (use the Convex preset).</li>
          <li>In the Convex dashboard, set <code>CLERK_JWT_ISSUER_DOMAIN</code> to that template's issuer URL.</li>
          <li>Redeploy the backend (<code>npx convex deploy</code> or restart <code>npx convex dev</code>).</li>
        </ol>
        <div className="flex gap-2 pt-2">
          <button className="btn btn-primary" onClick={() => window.location.reload()}>Retry</button>
          <button className="btn btn-secondary" onClick={() => signOut()}>Sign out</button>
        </div>
      </div>
    </div>
  );
}

function ProtectedRoute() {
  const { isLoaded, isSignedIn } = useAuth();
  const { isLoading: convexLoading, isAuthenticated } = useConvexAuth();
  const me = useQuery(api.auth.getCurrentUser, isAuthenticated ? {} : "skip");
  const [timedOut, setTimedOut] = useState(false);

  // If Clerk says "signed in" but Convex never authenticates, show setup help
  useEffect(() => {
    if (!isSignedIn || isAuthenticated) return;
    const t = setTimeout(() => setTimedOut(true), 8000);
    return () => clearTimeout(t);
  }, [isSignedIn, isAuthenticated]);

  if (!isLoaded) {
    return <LoadingFallback />;
  }

  if (!isSignedIn) {
    return <Navigate to="/login" replace />;
  }

  if (!isAuthenticated) {
    if (!convexLoading && timedOut) return <AuthSetupError />;
    return <LoadingFallback />;
  }

  // Wait until UserSync has created the user record + organization
  if (!me || !me.organizationId) {
    return <LoadingFallback />;
  }

  return (
    <OrganizationProvider>
      <DataProvider>
        <Outlet />
      </DataProvider>
    </OrganizationProvider>
  );
}

function PublicRoute() {
  const { isLoaded, isSignedIn } = useAuth();

  if (!isLoaded) {
    return <LoadingFallback />;
  }

  return isSignedIn ? <Navigate to="/" replace /> : <Outlet />;
}

function RootEntry() {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) return <LoadingFallback />;
  return isSignedIn ? <ProtectedRoute /> : <LandingPage />;
}

function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <ToastProvider>
          <Routes>
            {/* Public routes — use /* so Clerk SSO sub-paths (e.g. /sign-up/sso-callback) don't 404 */}
            <Route element={<PublicRoute />}>
              <Route path="/login/*" element={<LoginPage />} />
              <Route path="/sign-up/*" element={<SignUpPage />} />
            </Route>
            <Route path="/home" element={<LandingPage />} />

            {/* Root: Landing page when signed out, Dashboard when signed in */}
            <Route path="/" element={<RootEntry />}>
              <Route element={<MainLayout />}>
                <Route index element={page(<DashboardPage />)} />
              </Route>
            </Route>

            {/* Protected sub-routes */}
            <Route element={<ProtectedRoute />}>
              <Route element={<MainLayout />}>
                <Route path="warehouses" element={page(<WarehousesPage />)} />
                <Route path="items" element={page(<ItemsPage />)} />
                <Route path="items/:id" element={page(<ItemDetailPage />)} />
                <Route path="crops" element={page(<ItemsPage />)} />
                <Route path="crops/:id" element={page(<ItemDetailPage />)} />
                <Route path="resources" element={page(<ResourcesPage />)} />
                <Route path="allocations" element={page(<AllocationsPage />)} />
                <Route path="allocations/:id" element={page(<AllocationDetailPage />)} />
                <Route path="lots" element={page(<LotsPage />)} />
                <Route path="sales-orders" element={page(<SalesOrdersPage />)} />
                <Route path="cycle-counts" element={page(<CycleCountsPage />)} />
                <Route path="work-orders" element={page(<WorkOrdersPage />)} />
                <Route path="ai-insights" element={page(<AIInsightsPage />)} />
                <Route path="audit-log" element={page(<AuditLogPage />)} />
                <Route path="reports" element={page(<ReportsPage />)} />
                <Route path="team" element={page(<TeamPage />)} />
                <Route path="custom-fields" element={page(<CustomFieldsPage />)} />
              </Route>
            </Route>

            {/* Error pages */}
            <Route path="/unauthorized" element={<UnauthorizedPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </ToastProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}

export default App;
