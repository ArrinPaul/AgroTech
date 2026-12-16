import type { ReactNode } from "react";

export function KPI({
  label,
  value,
  meta,
  icon,
}: {
  label: string;
  value: string | number;
  meta?: string;
  icon?: ReactNode;
}) {
  return (
    <div className="card p-4 sm:p-5 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-[11px] font-mono font-bold uppercase tracking-[0.14em] text-[var(--text-muted)]">{label}</p>
        <p className="font-display text-3xl font-bold text-[var(--text-primary)] tracking-tight tabular-nums mt-1.5">
          {value}
        </p>
        {meta && (
          <p className="text-xs text-[var(--text-secondary)] mt-1 truncate">{meta}</p>
        )}
      </div>
      {icon && (
        <div
          className="w-9 h-9 rounded-sm border-2 border-[var(--ink)] bg-[var(--accent-subtle)] text-[var(--accent-text)] flex items-center justify-center flex-shrink-0"
          aria-hidden="true"
        >
          {icon}
        </div>
      )}
    </div>
  );
}
