import type { ReactNode } from "react";

export type PillTone = "neutral" | "success" | "warning" | "danger" | "info" | "accent";

const TONE_STYLES: Record<PillTone, { bg: string; text: string; border: string }> = {
  neutral: {
    bg: "var(--surface-subtle)",
    text: "var(--text-secondary)",
    border: "var(--border)",
  },
  success: {
    bg: "var(--status-success-bg)",
    text: "var(--status-success-text)",
    border: "var(--status-success-border)",
  },
  warning: {
    bg: "var(--status-warning-bg)",
    text: "var(--status-warning-text)",
    border: "var(--status-warning-border)",
  },
  danger: {
    bg: "var(--status-danger-bg)",
    text: "var(--status-danger-text)",
    border: "var(--status-danger-border)",
  },
  info: {
    bg: "var(--status-info-bg)",
    text: "var(--status-info-text)",
    border: "var(--status-info-border)",
  },
  accent: {
    bg: "var(--accent-subtle)",
    text: "var(--accent-text)",
    border: "var(--border)",
  },
};

export function StatusPill({
  tone = "neutral",
  dot = false,
  children,
  className = "",
}: {
  tone?: PillTone;
  dot?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const style = TONE_STYLES[tone];
  return (
    <span
      className={`badge ${className}`}
      style={{
        backgroundColor: style.bg,
        color: style.text,
        borderColor: style.border,
      }}
    >
      {dot && (
        <span
          className="w-1.5 h-1.5 rounded-full flex-shrink-0"
          style={{ backgroundColor: style.text }}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  );
}
