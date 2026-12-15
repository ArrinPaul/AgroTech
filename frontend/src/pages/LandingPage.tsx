import { Link } from "react-router-dom";
import { ArrowRight, Sprout, CheckCircle2, AlertTriangle, Shield } from "lucide-react";
import { BRAND } from "../config/brand";

const WORKFLOW_CHECKS = [
  {
    code: "CHK-01",
    title: "Bay Capacity Gate",
    detail: "Validates remaining warehouse tonnage before any crop allocation is committed.",
    status: "1,800 t free in Central Hub",
    tone: "ok",
  },
  {
    code: "CHK-02",
    title: "Input Stock Deduction",
    detail: "Links fertilizers and pesticides per crop unit and blocks transfers when stock runs short.",
    status: "Neem Oil: 45 L (9d cover)",
    tone: "warn",
  },
  {
    code: "CHK-03",
    title: "Immutable Audit Ledger",
    detail: "Records every facility edit, status change, and deallocation with user role and timestamp.",
    status: "Exportable to CSV & PDF",
    tone: "ok",
  },
] as const;

const ROLES = [
  {
    role: "ADMIN",
    scope: "Organization & Team Control",
    desc: "Manage members, assign roles, inspect audit logs, and configure regional hubs.",
  },
  {
    role: "MANAGER",
    scope: "Facility & Inventory Governance",
    desc: "Create and edit warehouses, crop batches, and agricultural input stock.",
  },
  {
    role: "OPERATOR",
    scope: "Floor Execution",
    desc: "Execute validated allocations, update crop stages, and adjust input quantities.",
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen flex flex-col" style={{ background: "var(--bg-primary)", color: "var(--text-primary)" }}>
      {/* Top Bar */}
      <header
        className="sticky top-0 z-30 h-[68px] px-6 md:px-12 flex items-center justify-between"
        style={{ background: "#0C0F0E", borderBottom: "1px solid #1E2522" }}
      >
        <Link to="/" className="flex items-center gap-3">
          <div
            className="w-8 h-8 rounded-md flex items-center justify-center text-white"
            style={{ background: "#15803D" }}
            aria-hidden="true"
          >
            <Sprout size={17} />
          </div>
          <span className="font-display font-bold text-base tracking-tight text-white">
            {BRAND.name}
          </span>
        </Link>

        <nav aria-label="Primary" className="hidden md:flex items-center gap-8 text-xs font-medium text-[#9CA8A2]">
          <a href="#floorplan" className="hover:text-white transition-colors">Bay Floorplan</a>
          <a href="#controls" className="hover:text-white transition-colors">Allocation Controls</a>
          <a href="#access" className="hover:text-white transition-colors">Access Control</a>
        </nav>

        <div className="flex items-center gap-2.5">
          <Link
            to="/login"
            className="px-3.5 py-2 rounded-md text-xs font-semibold text-[#E2E8E5] hover:bg-white/10 transition-colors"
          >
            Sign in
          </Link>
          <Link
            to="/sign-up"
            className="px-4 py-2 rounded-md text-xs font-semibold text-white transition-colors"
            style={{ background: "#15803D" }}
          >
            Create workspace
          </Link>
        </div>
      </header>

      {/* Architectural Dark Hero */}
      <section
        id="floorplan"
        className="px-6 md:px-12 py-16 md:py-24"
        style={{ background: "#0C0F0E", color: "#F4F6F5", borderBottom: "1px solid #1E2522" }}
      >
        <div className="max-w-[1240px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <p className="font-mono text-xs font-semibold uppercase tracking-[0.14em]" style={{ color: "#84CC16" }}>
              Agricultural Warehouse &amp; Cold-Chain Ledger
            </p>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-[54px] font-bold tracking-[-0.03em] leading-[1.04] text-white">
              Every silo, bay, and crop batch accounted for.
            </h1>
            <p className="text-base sm:text-[17px] leading-relaxed text-[#9CA8A2] max-w-xl">
              Track regional storage capacity, produce stages, and fertilizer or pesticide stock in one organization-isolated workspace with real-time allocation checks.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                to="/login"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-md text-sm font-semibold text-white transition-colors"
                style={{ background: "#15803D" }}
              >
                Open operations desk
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
              <Link
                to="/sign-up"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-md text-sm font-semibold text-[#E2E8E5] border border-[#2A3430] hover:bg-white/5 transition-colors"
              >
                Create organization
              </Link>
            </div>
          </div>

          {/* Custom Architectural SVG Bay Floorplan */}
          <div className="lg:col-span-6">
            <div className="rounded-xl p-5 sm:p-6" style={{ background: "#131816", border: "1px solid #242D29" }}>
              <div className="flex items-center justify-between mb-4">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-wider" style={{ color: "#84CC16" }}>
                  BAY FLOORPLAN · REGIONAL STORAGE
                </span>
                <span className="font-mono text-[11px] text-[#9CA8A2]">
                  37,800 t TOTAL CAPACITY
                </span>
              </div>

              <svg
                viewBox="0 0 520 300"
                className="w-full h-auto"
                role="img"
                aria-label="Regional warehouse bay utilization schematic"
              >
                <rect x="0" y="0" width="520" height="300" rx="8" fill="#0C0F0E" stroke="#242D29" />

                {/* Bay 1: Central Hub */}
                <rect x="18" y="18" width="234" height="122" rx="6" fill="#151B18" stroke="#2B3731" />
                <rect x="18" y="18" width="192" height="122" rx="6" fill="#15803D" opacity="0.24" />
                <text x="32" y="46" fill="#F4F6F5" fontSize="13" fontFamily="Space Grotesk, sans-serif" fontWeight="600">
                  Central Distribution Hub
                </text>
                <text x="32" y="66" fill="#8E9E96" fontSize="11" fontFamily="Plus Jakarta Sans, sans-serif">
                  Pune, MH · Dry &amp; Ambient
                </text>
                <text x="32" y="122" fill="#84CC16" fontSize="12" fontFamily="IBM Plex Mono, monospace" fontWeight="500">
                  82% · 9,840 / 12,000 t
                </text>

                {/* Bay 2: Cold Chain Depot */}
                <rect x="268" y="18" width="234" height="122" rx="6" fill="#151B18" stroke="#2B3731" />
                <rect x="268" y="18" width="75" height="122" rx="6" fill="#15803D" opacity="0.24" />
                <text x="282" y="46" fill="#F4F6F5" fontSize="13" fontFamily="Space Grotesk, sans-serif" fontWeight="600">
                  Cold Chain Depot
                </text>
                <text x="282" y="66" fill="#8E9E96" fontSize="11" fontFamily="Plus Jakarta Sans, sans-serif">
                  Nashik, MH · 4°C Controlled
                </text>
                <text x="282" y="122" fill="#A7B5AE" fontSize="12" fontFamily="IBM Plex Mono, monospace" fontWeight="500">
                  32% · 1,260 / 4,000 t
                </text>

                {/* Bay 3: Koregaon Backroom (Critical) */}
                <rect x="18" y="158" width="234" height="124" rx="6" fill="#1C1414" stroke="#7F1D1D" />
                <rect x="18" y="158" width="222" height="124" rx="6" fill="#DC2626" opacity="0.22" />
                <text x="32" y="186" fill="#F4F6F5" fontSize="13" fontFamily="Space Grotesk, sans-serif" fontWeight="600">
                  Retail Backroom - Koregaon
                </text>
                <text x="32" y="206" fill="#FCA5A5" fontSize="11" fontFamily="Plus Jakarta Sans, sans-serif">
                  Pune, MH · Rebalance Advised
                </text>
                <text x="32" y="264" fill="#FCA5A5" fontSize="12" fontFamily="IBM Plex Mono, monospace" fontWeight="500">
                  95% CRITICAL · 90 t free
                </text>

                {/* Bay 4: Grain Silo North */}
                <rect x="268" y="158" width="234" height="124" rx="6" fill="#151B18" stroke="#2B3731" />
                <rect x="268" y="158" width="72" height="124" rx="6" fill="#15803D" opacity="0.24" />
                <text x="282" y="186" fill="#F4F6F5" fontSize="13" fontFamily="Space Grotesk, sans-serif" fontWeight="600">
                  Grain Silo North
                </text>
                <text x="282" y="206" fill="#8E9E96" fontSize="11" fontFamily="Plus Jakarta Sans, sans-serif">
                  Ahmednagar, MH · Bulk Grain
                </text>
                <text x="282" y="264" fill="#A7B5AE" fontSize="12" fontFamily="IBM Plex Mono, monospace" fontWeight="500">
                  31% · 6,200 / 20,000 t
                </text>
              </svg>
            </div>
          </div>
        </div>
      </section>

      {/* Operational Controls Section */}
      <section id="controls" className="px-6 md:px-12 py-16 md:py-20">
        <div className="max-w-[1240px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-5 space-y-4">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--accent-text)]">
              Pre-Commit Validation
            </p>
            <h2 className="font-display text-3xl font-bold tracking-tight text-[var(--text-primary)]">
              Catch capacity overflows and input shortages before they happen.
            </h2>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              Every crop allocation runs automatic checks against remaining warehouse space and required fertilizer or pesticide stock before writing to your ledger.
            </p>
            <div className="pt-2">
              <Link to="/sign-up" className="btn btn-secondary text-xs">
                Set up your organization
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-7 card divide-y divide-[var(--border)] overflow-hidden">
            {WORKFLOW_CHECKS.map((item) => (
              <div key={item.code} className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-[11px] font-semibold text-[var(--text-muted)]">
                      {item.code}
                    </span>
                    <h3 className="font-display font-semibold text-base text-[var(--text-primary)]">
                      {item.title}
                    </h3>
                  </div>
                  <p className="text-sm text-[var(--text-secondary)]">{item.detail}</p>
                </div>

                <span
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-mono font-medium flex-shrink-0 border"
                  style={
                    item.tone === "warn"
                      ? {
                          background: "var(--status-warning-bg)",
                          color: "var(--status-warning-text)",
                          borderColor: "var(--status-warning-border)",
                        }
                      : {
                          background: "var(--status-success-bg)",
                          color: "var(--status-success-text)",
                          borderColor: "var(--status-success-border)",
                        }
                  }
                >
                  {item.tone === "warn" ? (
                    <AlertTriangle size={13} aria-hidden="true" />
                  ) : (
                    <CheckCircle2 size={13} aria-hidden="true" />
                  )}
                  {item.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Role-Based Access Band */}
      <section
        id="access"
        className="px-6 md:px-12 py-16 mt-auto"
        style={{ background: "#0C0F0E", color: "#F4F6F5", borderTop: "1px solid #1E2522" }}
      >
        <div className="max-w-[1240px] mx-auto space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <p className="inline-flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider" style={{ color: "#84CC16" }}>
                <Shield size={14} aria-hidden="true" />
                Multi-Tenant Permissions
              </p>
              <h2 className="font-display text-2xl md:text-3xl font-bold tracking-tight text-white mt-2">
                Three clear operational roles. Zero cross-org leakage.
              </h2>
            </div>
            <Link
              to="/login"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs font-semibold text-white w-fit"
              style={{ background: "#15803D" }}
            >
              Sign in to workspace
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {ROLES.map((r) => (
              <div key={r.role} className="rounded-lg p-5 space-y-2" style={{ background: "#131816", border: "1px solid #242D29" }}>
                <span className="font-mono text-xs font-semibold" style={{ color: "#84CC16" }}>
                  {r.role}
                </span>
                <h3 className="font-display text-base font-semibold text-white">{r.scope}</h3>
                <p className="text-sm text-[#9CA8A2] leading-relaxed">{r.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer
        className="px-6 md:px-12 py-5 text-xs flex flex-col sm:flex-row items-center justify-between gap-3"
        style={{ background: "#0C0F0E", color: "#8E9E96", borderTop: "1px solid #1E2522" }}
      >
        <span>{BRAND.name} · {BRAND.tagline}</span>
        <div className="flex items-center gap-6">
          <Link to="/login" className="hover:text-white transition-colors">Sign in</Link>
          <Link to="/sign-up" className="hover:text-white transition-colors">Create workspace</Link>
        </div>
      </footer>
    </div>
  );
}
