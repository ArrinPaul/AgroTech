import { SignIn } from "@clerk/clerk-react";
import { Sprout } from "lucide-react";
import { BRAND } from "../config/brand";
import { useTheme } from "../contexts/ThemeContext";

export default function LoginPage() {
  const { theme } = useTheme();
  const isDark = theme === "dark";
  return (
    <div className="min-h-screen flex" style={{ background: "var(--bg-primary)" }}>
      {/* Left panel — Dark Command Rail identity */}
      <aside
        className="hidden lg:flex lg:w-[46%] xl:w-[44%] flex-col justify-between p-10 xl:p-14"
        style={{ background: "var(--rail-bg)", borderRight: "1px solid var(--rail-border)", color: "var(--rail-text)" }}
      >
        <div className="flex items-center gap-3">
          <div
            className="w-9 h-9 rounded-md flex items-center justify-center text-white"
            style={{ background: "var(--rail-active-bg)" }}
            aria-hidden="true"
          >
            <Sprout size={18} />
          </div>
          <div>
            <p className="font-display font-bold text-base leading-none" style={{ color: "var(--rail-text)" }}>
              {BRAND.name}
            </p>
            <p className="text-xs mt-1" style={{ color: "var(--rail-text-muted)" }}>{BRAND.tagline}</p>
          </div>
        </div>

        <div className="space-y-6 max-w-md my-auto py-8">
          <div className="space-y-3">
            <p className="text-xs font-mono uppercase tracking-wider" style={{ color: "#5EEAD4" }}>
              Agricultural Warehouse Ledger
            </p>
            <h1 className="font-display text-3xl xl:text-4xl font-bold tracking-tight leading-[1.15]" style={{ color: "#FFFFFF" }}>
              Capacity, crop intake, and stock in one ledger.
            </h1>
            <p className="text-sm leading-relaxed" style={{ color: "var(--rail-text-muted)" }}>
              Monitor cold-chain depots, grain silos, and input stock with real-time capacity checks and a complete audit trail.
            </p>
          </div>

          <div className="rounded-lg p-4 space-y-3" style={{ background: "var(--rail-surface)", border: "1px solid var(--rail-border)" }}>
            <div className="flex items-center justify-between text-xs" style={{ color: "var(--rail-text-muted)" }}>
              <span className="font-mono uppercase tracking-wider">Workspace Modules</span>
              <span className="font-mono" style={{ color: "#5EEAD4" }}>RBAC · Multi-Tenant</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 rounded-md" style={{ background: "var(--rail-bg)" }}>
                <p className="font-semibold" style={{ color: "#FFFFFF" }}>Warehouses</p>
                <p className="mt-0.5" style={{ color: "var(--rail-text-muted)" }}>Bay load &amp; heatmaps</p>
              </div>
              <div className="p-2.5 rounded-md" style={{ background: "var(--rail-bg)" }}>
                <p className="font-semibold" style={{ color: "#FFFFFF" }}>Allocations</p>
                <p className="mt-0.5" style={{ color: "var(--rail-text-muted)" }}>Validated transfers</p>
              </div>
              <div className="p-2.5 rounded-md" style={{ background: "var(--rail-bg)" }}>
                <p className="font-semibold" style={{ color: "#FFFFFF" }}>Input Stock</p>
                <p className="mt-0.5" style={{ color: "var(--rail-text-muted)" }}>Depletion alerts</p>
              </div>
              <div className="p-2.5 rounded-md" style={{ background: "var(--rail-bg)" }}>
                <p className="font-semibold" style={{ color: "#FFFFFF" }}>Audit &amp; PDF</p>
                <p className="mt-0.5" style={{ color: "var(--rail-text-muted)" }}>Timestamped exports</p>
              </div>
            </div>
          </div>
        </div>

        <p className="text-xs" style={{ color: "var(--rail-text-muted)" }}>
          Admin, Manager, and Operator access · Organization isolated
        </p>
      </aside>

      {/* Right panel */}
      <main className="flex-1 flex items-center justify-center p-6 lg:p-10">
        <div className="w-full max-w-[420px] space-y-6">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div
              className="w-8 h-8 rounded-md flex items-center justify-center text-white"
              style={{ background: "var(--accent)" }}
              aria-hidden="true"
            >
              <Sprout size={17} />
            </div>
            <span className="font-semibold text-base text-[var(--text-primary)]">
              {BRAND.name}
            </span>
          </div>

          <div>
            <h2 className="text-2xl font-semibold text-[var(--text-primary)] tracking-tight">
              Sign in to {BRAND.name}
            </h2>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              Enter your account credentials to open your organization workspace.
            </p>
          </div>

          <div>
            <SignIn
              path="/login"
              routing="path"
              signUpUrl="/sign-up"
              fallbackRedirectUrl="/"
              appearance={{
                variables: isDark
                  ? {
                      colorPrimary: "#34A874",
                      colorBackground: "#161A18",
                      colorText: "#EEF1EE",
                      colorTextSecondary: "#A7B2AB",
                      colorInputBackground: "#1D221F",
                      colorInputText: "#EEF1EE",
                      colorNeutral: "#EEF1EE",
                    }
                  : {
                      colorPrimary: "#1E6B47",
                      colorBackground: "#FFFFFF",
                      colorText: "#161B18",
                      colorTextSecondary: "#4A544E",
                      colorInputBackground: "#FFFFFF",
                      colorInputText: "#161B18",
                    },
                elements: {
                  rootBox: "mx-auto w-full",
                  cardBox: "shadow-none w-full",
                  card: "shadow-none border border-[var(--border)] rounded-md",
                  headerTitle: "hidden",
                  headerSubtitle: "hidden",
                  socialButtonsBlockButton: "border border-[var(--border)] rounded-md h-11 font-medium transition-colors",
                  socialButtonsBlockButtonText: "font-medium text-sm",
                  formFieldInput: "h-11 text-sm rounded-md",
                  formFieldLabel: "text-xs font-medium mb-1.5",
                  formButtonPrimary: "h-11 w-full text-sm font-semibold rounded-md",
                  footerActionLink: "font-semibold hover:underline",
                  footer: "pt-4",
                  formFieldErrorText: "text-xs mt-1",
                  alertText: "text-xs",
                  alert: "rounded-md border",
                },
              }}
            />
          </div>

          <p className="text-center text-xs text-[var(--text-muted)]">
            New to {BRAND.name}?{" "}
            <a href="/sign-up" className="text-[var(--accent-text)] font-semibold hover:underline">
              Create an account
            </a>
          </p>
        </div>
      </main>
    </div>
  );
}
