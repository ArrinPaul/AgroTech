import { SignUp } from "@clerk/clerk-react";
import { Sprout } from "lucide-react";
import { BRAND } from "../config/brand";
import { useTheme } from "../contexts/ThemeContext";

const STEPS = [
  { num: "01", label: "Register storage hubs", desc: "Define silos, cold-chain depots, and capacity limits." },
  { num: "02", label: "Track crop & input stock", desc: "Log harvest batches alongside fertilizer and pesticide stock." },
  { num: "03", label: "Commit validated allocations", desc: "Check bay capacity and input availability before every transfer." },
];

export default function SignUpPage() {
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
              Workspace Onboarding
            </p>
            <h1 className="font-display text-3xl xl:text-4xl font-bold tracking-tight leading-[1.15]" style={{ color: "#FFFFFF" }}>
              Set up your warehouse workspace.
            </h1>
            <p className="text-sm leading-relaxed" style={{ color: "var(--rail-text-muted)" }}>
              Your account starts with an isolated organization where you can manage facilities, stock, and team roles.
            </p>
          </div>

          <div className="space-y-3">
            {STEPS.map((step) => (
              <div key={step.num} className="flex items-start gap-3 p-3 rounded-md" style={{ background: "var(--rail-surface)", border: "1px solid var(--rail-border)" }}>
                <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded" style={{ background: "var(--rail-bg)", color: "#5EEAD4" }}>
                  {step.num}
                </span>
                <div>
                  <p className="text-sm font-medium" style={{ color: "#FFFFFF" }}>{step.label}</p>
                  <p className="text-xs mt-0.5 leading-relaxed" style={{ color: "var(--rail-text-muted)" }}>{step.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <p className="text-xs" style={{ color: "var(--rail-text-muted)" }}>
          Organization-isolated data · CSV &amp; PDF exports included
        </p>
      </aside>

      {/* Right panel */}
      <main className="flex-1 flex items-center justify-center p-6 lg:p-10">
        <div className="w-full max-w-[440px] space-y-6">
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
              Create your account
            </h2>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              Sign up to create your organization and start tracking inventory.
            </p>
          </div>

          <div>
            <SignUp
              path="/sign-up"
              routing="path"
              signInUrl="/login"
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
            Already have an account?{" "}
            <a href="/login" className="text-[var(--accent-text)] font-semibold hover:underline">
              Sign in
            </a>
          </p>
        </div>
      </main>
    </div>
  );
}
