import { useState, useEffect } from "react";
import { Link, NavLink, Outlet, useNavigate, useLocation } from "react-router-dom";
import {
  LayoutDashboard, Warehouse, BookOpen, FlaskConical,
  GitMerge, Layers, ShoppingCart, ClipboardCheck, Factory, BrainCircuit, ClipboardList, FileBarChart2,
  Menu, X, LogOut, ChevronRight, BookOpen as BrandIcon, Sun, Moon, Keyboard,
  PanelLeftClose, PanelLeft, Users, SlidersHorizontal, Globe,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import i18n, { setAppLocale, type SupportedLocale } from "../i18n";
import { useAuth } from "../auth/authContext";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { useData } from "../contexts/ConvexDataContext";
import { useOrganization } from "../contexts/OrganizationContext";
import { useTheme } from "../contexts/ThemeContext";
import { useToast } from "../components/Toast";
import { OrganizationSelector } from "../components/OrganizationSelector";
import OfflineBanner from "../components/OfflineBanner";
import NotificationPanel from "../components/ConvexNotificationPanel";
import { BRAND } from "../config/brand";
import { getDomainConfig } from "../config/domain";
import { useGlobalKeyboardShortcuts } from "../hooks/useAccessibility";
import {
  SkipNavLink,
  AriaLiveRegions,
  KeyboardShortcutsHelp,
} from "../components/AccessibilityUI";

const NAV = [
  { to: "/", get label() { return i18n.t("nav.dashboard"); }, icon: LayoutDashboard, section: "Overview" },
  { to: "/warehouses", get label() { return i18n.t("nav.warehouses"); }, icon: Warehouse, section: "Operations" },
  { to: "/items", get label() { return i18n.t("nav.items"); }, icon: BookOpen, section: "Operations" },
  { to: "/resources", get label() { return i18n.t("nav.resources"); }, icon: FlaskConical, section: "Operations" },
  { to: "/allocations", get label() { return i18n.t("nav.allocations"); }, icon: GitMerge, section: "Operations" },
  { to: "/lots", get label() { return i18n.t("nav.lots"); }, icon: Layers, section: "Operations" },
  { to: "/sales-orders", get label() { return i18n.t("nav.salesOrders"); }, icon: ShoppingCart, section: "Operations" },
  { to: "/cycle-counts", get label() { return i18n.t("nav.cycleCounts"); }, icon: ClipboardCheck, section: "Operations" },
  { to: "/work-orders", get label() { return i18n.t("nav.workOrders"); }, icon: Factory, section: "Operations" },
  { to: "/ai-insights", get label() { return i18n.t("nav.aiInsights"); }, icon: BrainCircuit, section: "Intelligence" },
  { to: "/audit-log", get label() { return i18n.t("nav.auditLog"); }, icon: ClipboardList, section: "Intelligence" },
  { to: "/reports", get label() { return i18n.t("nav.reports"); }, icon: FileBarChart2, section: "Intelligence" },
  { to: "/team", get label() { return i18n.t("nav.team"); }, icon: Users, section: "Settings" },
  { to: "/custom-fields", get label() { return i18n.t("nav.customFields"); }, icon: SlidersHorizontal, section: "Settings" },
];

const SECTIONS = ["Overview", "Operations", "Intelligence", "Settings"] as const;
const SECTION_KEYS = {
  Overview: "nav.sectionOverview",
  Operations: "nav.sectionOperations",
  Intelligence: "nav.sectionIntelligence",
  Settings: "nav.sectionSettings",
} as const;

const ROLE_DOT: Record<string, string> = {
  ADMIN: "var(--status-danger-text)",
  MANAGER: "var(--status-info-text)",
  OPERATOR: "var(--accent)",
};

export default function MainLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const { signOut } = useAuth();
  const { organizationName } = useData();
  const { selectedOrganization } = useOrganization();
  const domain = getDomainConfig(selectedOrganization?.industry, selectedOrganization?.customDomainConfig);
  const { theme, toggleTheme } = useTheme();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const { t, i18n } = useTranslation();
  const currentUser = useQuery(api.auth.getCurrentUser);

  useGlobalKeyboardShortcuts({
    navigate_dashboard: () => navigate("/"),
    navigate_warehouses: () => navigate("/warehouses"),
    navigate_items: () => navigate("/items"),
    navigate_resources: () => navigate("/resources"),
    navigate_allocations: () => navigate("/allocations"),
    navigate_ai_insights: () => navigate("/ai-insights"),
    navigate_audit_log: () => navigate("/audit-log"),
    navigate_reports: () => navigate("/reports"),
    show_shortcuts: () => setShortcutsOpen(true),
  });

  const pathname = location.pathname;
  useEffect(() => {
    if (mobileOpen) {
      const timer = requestAnimationFrame(() => setMobileOpen(false));
      return () => cancelAnimationFrame(timer);
    }
  }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const handler = () => {
      if (window.innerWidth >= 768) setMobileOpen(false);
    };
    window.addEventListener("resize", handler);
    return () => window.removeEventListener("resize", handler);
  }, []);

  async function handleLogout() {
    await signOut();
    try {
      localStorage.removeItem("agrotech_current_org");
    } catch {
      /* ignore */
    }
    addToast(t("common.signedOut"), "info");
    navigate("/login");
  }

  const navItems = NAV.map((item) => {
    if (item.to === "/") return { ...item, label: t("nav.dashboard") };
    if (item.to === "/warehouses") return { ...item, label: domain.terms.warehouses };
    if (item.to === "/items") return { ...item, label: domain.terms.items };
    if (item.to === "/resources") return { ...item, label: domain.terms.resources };
    if (item.to === "/allocations") return { ...item, label: domain.terms.allocations };
    if (item.to === "/lots") return { ...item, label: t("nav.lots") };
    if (item.to === "/sales-orders") return { ...item, label: t("nav.salesOrders") };
    if (item.to === "/cycle-counts") return { ...item, label: t("nav.cycleCounts") };
    if (item.to === "/work-orders") return { ...item, label: t("nav.workOrders") };
    if (item.to === "/ai-insights") return { ...item, label: t("nav.aiInsights") };
    if (item.to === "/audit-log") return { ...item, label: t("nav.auditLog") };
    if (item.to === "/reports") return { ...item, label: t("nav.reports") };
    if (item.to === "/team") return { ...item, label: t("nav.team") };
    if (item.to === "/custom-fields") return { ...item, label: t("nav.customFields") };
    return item;
  });

  const PAGE_TITLES: Record<string, string> = {
    "": "Dashboard",
    account: t("account.title"),
    warehouses: domain.terms.warehouses,
    items: domain.terms.items,
    resources: domain.terms.resources,
    allocations: domain.terms.allocations,
    lots: "Lots & Serials",
    "sales-orders": "Sales Orders",
    "cycle-counts": "Cycle Counts",
    "work-orders": "Work Orders",
    "ai-insights": "AI Insights",
    "audit-log": "Audit Log",
    reports: "Reports",
    team: "Team",
  };
  const seg = location.pathname.split("/")[1] ?? "";
  const currentPage = PAGE_TITLES[seg] ?? seg.replace(/-/g, " ");

  useEffect(() => {
    document.title = `${currentPage} — ${BRAND.name}`;
  }, [currentPage]);

  const userName = currentUser?.name || currentUser?.email || "User";
  const userInitial = userName.charAt(0).toUpperCase();
  const userRole = currentUser?.role ?? "—";
  const dotColor = ROLE_DOT[userRole] ?? "var(--text-muted)";

  const sidebarContent = (isDesktop: boolean) => {
    const expanded = isDesktop ? sidebarOpen : true;
    return (
      <>
        {/* Brand */}
        <div className="flex items-center gap-3 px-4 py-4 min-h-[60px]" style={{ borderBottom: "1px solid var(--rail-border)" }}>
          <div
            className="w-8 h-8 rounded-md flex items-center justify-center flex-shrink-0 text-white"
            style={{ background: "var(--rail-active-bg)" }}
            aria-hidden="true"
          >
            <BrandIcon size={17} />
          </div>
          {expanded && (
            <div className="overflow-hidden min-w-0">
              <p className="font-display font-bold text-sm tracking-tight leading-none truncate" style={{ color: "var(--rail-text)" }}>
                {BRAND.shortName}
              </p>
              <p className="text-[11px] mt-1 truncate" style={{ color: "var(--rail-text-muted)" }}>
                {organizationName || "No organization"}
              </p>
            </div>
          )}
          {!isDesktop && (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label={t("nav.closeMenu")}
              className="ml-auto p-1.5 rounded-md md:hidden"
              style={{ color: "var(--rail-text-muted)" }}
            >
              <X size={18} aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Navigation */}
        <nav aria-label={t("nav.primary")} className="flex-1 px-3 py-3 overflow-y-auto space-y-4">
          {SECTIONS.map((section) => {
            const items = navItems.filter((n) => n.section === section);
            if (items.length === 0) return null;
            return (
              <div key={section}>
                {expanded && (
                  <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider" style={{ color: "var(--rail-text-muted)" }}>
                    {t(SECTION_KEYS[section])}
                  </p>
                )}
                <div className="space-y-0.5">
                  {items.map(({ to, label, icon: Icon }) => (
                    <NavLink
                      key={to}
                      to={to}
                      end={to === "/"}
                      className={({ isActive }) =>
                        `sidebar-nav-item ${isActive ? "active" : ""} ${
                          !expanded ? "justify-center px-0" : ""
                        }`
                      }
                      title={!expanded ? label : undefined}
                    >
                      <Icon size={17} className="flex-shrink-0" aria-hidden="true" />
                      {expanded && <span className="truncate">{label}</span>}
                    </NavLink>
                  ))}
                </div>
              </div>
            );
          })}
        </nav>

        {/* Footer */}
        <div className="p-3 space-y-2" style={{ borderTop: "1px solid var(--rail-border)" }}>
          <button
            type="button"
            onClick={() => setAppLocale(i18n.language === "hi" ? "en" : "hi")}
            aria-label={t("common.language")}
            className={`flex items-center gap-2.5 w-full px-2.5 py-2 text-xs font-medium rounded-md transition-colors hover:bg-white/5 ${
 !expanded ? "justify-center" : ""
            }`}
            style={{ color: "var(--rail-text-muted)" }}
          >
            <Globe size={15} aria-hidden="true" />
            {expanded && (
              <span>{((i18n.language as SupportedLocale) === "hi" ? "हिन्दी (HI)" : "English (EN)")}</span>
            )}
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className={`flex items-center gap-2.5 w-full px-2.5 py-2 text-xs font-medium rounded-md transition-colors hover:bg-white/5 ${
 !expanded ? "justify-center" : ""
            }`}
            style={{ color: "var(--rail-text-muted)" }}
          >
            {theme === "dark" ? (
              <Sun size={15} aria-hidden="true" />
            ) : (
              <Moon size={15} aria-hidden="true" />
            )}
            {expanded && <span>{theme === "dark" ? "Light mode" : "Dark mode"}</span>}
          </button>

          {expanded ? (
            <div className="flex items-center gap-2.5 px-2.5 py-2 rounded-md" style={{ background: "var(--rail-surface)", border: "1px solid var(--rail-border)" }}>
              <div
                className="w-7 h-7 rounded-md flex items-center justify-center flex-shrink-0 text-white text-xs font-semibold"
                style={{ background: "var(--rail-active-bg)" }}
                aria-hidden="true"
              >
                {userInitial}
              </div>
              <div className="overflow-hidden flex-1 min-w-0">
                <Link
                  to="/account"
                  title={t("account.link")}
                  className="block text-xs font-medium truncate hover:underline"
                  style={{ color: "var(--rail-text)" }}
                >
                  {userName}
                </Link>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span
                    className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                    style={{ backgroundColor: dotColor }}
                    aria-hidden="true"
                  />
                  <span className="text-[11px] font-mono" style={{ color: "var(--rail-text-muted)" }}>
                    {userRole}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex justify-center">
              <div
                className="w-8 h-8 rounded-md flex items-center justify-center text-white text-xs font-semibold"
                style={{ background: "var(--rail-active-bg)" }}
                title={userName}
              >
                {userInitial}
              </div>
            </div>
          )}

          {expanded && (
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-2.5 w-full px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors hover:bg-[var(--status-danger-bg)] hover:text-[var(--status-danger-text)]"
              style={{ color: "var(--rail-text-muted)" }}
            >
              <LogOut size={15} aria-hidden="true" />
              <span>{t("common.signOut")}</span>
            </button>
          )}
        </div>
      </>
    );
  };

  return (
    <div className="flex min-h-screen" style={{ background: "var(--bg-primary)" }}>
      <SkipNavLink />
      <AriaLiveRegions />

      {/* Keyboard Shortcuts Modal */}
      {shortcutsOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center"
          onClick={() => setShortcutsOpen(false)}
        >
          <div className="fixed inset-0 bg-black/40" aria-hidden="true" />
          <div
            className="relative card p-6 max-w-lg w-full mx-4 max-h-[80vh] overflow-y-auto"
            style={{ boxShadow: "var(--shadow-lg)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <KeyboardShortcutsHelp onClose={() => setShortcutsOpen(false)} />
          </div>
        </div>
      )}

      {/* Mobile backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/35 z-40 md:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Mobile sidebar */}
      <aside
        aria-label={t("nav.mobile")}
        className="fixed inset-y-0 left-0 z-50 w-[248px] flex flex-col transition-transform duration-200 md:hidden"
        style={{
          background: "var(--rail-bg)",
          borderRight: "1px solid var(--rail-border)",
          transform: mobileOpen ? "translateX(0)" : "translateX(-100%)",
        }}
      >
        {sidebarContent(false)}
      </aside>

      {/* Desktop sidebar */}
      <aside
        aria-label={t("nav.sidebar")}
        className="hidden md:flex flex-col flex-shrink-0 sticky top-0 h-screen transition-[width] duration-200"
        style={{
          background: "var(--rail-bg)",
          borderRight: "1px solid var(--rail-border)",
          width: sidebarOpen ? "var(--sidebar-width)" : "var(--sidebar-collapsed)",
        }}
      >
        {sidebarContent(true)}
      </aside>

      {/* Main content */}
      <div className="flex flex-col flex-1 min-w-0">
        <header
          className="sticky top-0 flex items-center gap-3 px-4 md:px-6 min-h-[60px] z-10 bg-[var(--surface)] border-b border-[var(--border)]"
        >
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label={t("nav.openMenu")}
            className="p-2 rounded-md hover:bg-[var(--surface-subtle)] text-[var(--text-secondary)] md:hidden"
          >
            <Menu size={18} aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-label={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
            className="p-2 rounded-md hover:bg-[var(--surface-subtle)] text-[var(--text-secondary)] hidden md:flex items-center justify-center"
            title={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
          >
            {sidebarOpen ? (
              <PanelLeftClose size={17} aria-hidden="true" />
            ) : (
              <PanelLeft size={17} aria-hidden="true" />
            )}
          </button>

          <div className="flex items-center gap-1.5 text-sm min-w-0">
            <span className="text-[var(--text-muted)] font-medium hidden sm:inline">
              {BRAND.shortName}
            </span>
            <ChevronRight
              size={14}
              className="text-[var(--text-muted)] hidden sm:inline"
              aria-hidden="true"
            />
            <span className="text-[var(--text-primary)] font-semibold capitalize truncate">
              {currentPage}
            </span>
          </div>

          <div className="ml-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShortcutsOpen(true)}
              aria-label={t("a11y.keyboardShortcutsLower")}
              className="p-2 rounded-md hover:bg-[var(--surface-subtle)] text-[var(--text-secondary)] hidden md:flex items-center justify-center"
              title={t("a11y.keyboardShortcutsHint")}
            >
              <Keyboard size={16} aria-hidden="true" />
            </button>
            <NotificationPanel />
            <div className="hidden md:block">
              <OrganizationSelector />
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              className="p-2 rounded-md hover:bg-[var(--surface-subtle)] text-[var(--text-secondary)] md:hidden"
            >
              {theme === "dark" ? (
                <Sun size={17} aria-hidden="true" />
              ) : (
                <Moon size={17} aria-hidden="true" />
              )}
            </button>
          </div>
        </header>

        <OfflineBanner />

        <main id="main-content" className="flex-1 p-4 md:p-6">
          <div className="max-w-[1400px] mx-auto page-enter">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
