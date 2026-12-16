import { useTranslation } from "react-i18next";
import type { ReactNode } from "react";
import { BookOpen } from "lucide-react";
import { BRAND } from "../../config/brand";

interface AuthShellProps {
  eyebrow: string;
  headline: string;
  description: string;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}

/** Shared two-panel layout for sign-in, sign-up and account-recovery screens. */
export function AuthShell({ eyebrow, headline, description, title, subtitle, children, footer }: AuthShellProps) {
  const { t } = useTranslation();
  return (
    <div className="min-h-screen flex" style={{ background: "var(--bg-primary)" }}>
      <aside
        className="hidden lg:flex lg:w-[46%] xl:w-[44%] flex-col justify-between p-10 xl:p-14"
        style={{ background: "var(--rail-bg)", borderRight: "1px solid var(--rail-border)", color: "var(--rail-text)" }}
      >
        <div className="flex items-center gap-3">
          <div
            className="w-9 h-9 rounded-md flex items-center justify-center"
            style={{ background: "var(--rail-active-bg)", color: "var(--rail-active-text)" }}
            aria-hidden="true"
          >
            <BookOpen size={18} />
          </div>
          <div>
            <p className="font-display font-bold text-base leading-none" style={{ color: "var(--rail-text)" }}>
              {BRAND.name}
            </p>
            <p className="text-xs mt-1" style={{ color: "var(--rail-text-muted)" }}>{BRAND.tagline}</p>
          </div>
        </div>

        <div className="space-y-3 max-w-md my-auto py-8">
          <p className="text-xs font-mono uppercase tracking-wider" style={{ color: "var(--highlight)" }}>{eyebrow}</p>
          <h1 className="font-display text-3xl xl:text-4xl font-bold tracking-tight leading-[1.15]" style={{ color: "var(--rail-text)" }}>
            {headline}
          </h1>
          <p className="text-sm leading-relaxed" style={{ color: "var(--rail-text-muted)" }}>{description}</p>
        </div>

        <p className="text-xs" style={{ color: "var(--rail-text-muted)" }}>
          {t("auth.shell.footerNote")}
        </p>
      </aside>

      <main className="flex-1 flex items-center justify-center p-6 lg:p-10">
        <div className="w-full max-w-[420px] space-y-6">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div
              className="w-8 h-8 rounded-md flex items-center justify-center"
              style={{ background: "var(--accent)" }}
              aria-hidden="true"
            >
              <BookOpen size={17} />
            </div>
            <span className="font-semibold text-base text-[var(--text-primary)]">{BRAND.name}</span>
          </div>

          <div>
            <h2 className="text-2xl font-semibold text-[var(--text-primary)] tracking-tight">{title}</h2>
            {subtitle && <p className="text-sm text-[var(--text-secondary)] mt-1">{subtitle}</p>}
          </div>

          {children}

          {footer && <div className="text-center text-xs text-[var(--text-muted)]">{footer}</div>}
        </div>
      </main>
    </div>
  );
}

export function FormMessage({ kind, children }: { kind: "error" | "success"; children: ReactNode }) {
  const tone = kind === "error" ? "var(--status-danger-text)" : "var(--accent-text)";
  return (
    <p role={kind === "error" ? "alert" : "status"} className="text-sm rounded-md border border-[var(--border)] p-3" style={{ color: tone }}>
      {children}
    </p>
  );
}
