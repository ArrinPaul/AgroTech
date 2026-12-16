import type { ReactNode } from "react";

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}

export default function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div
      role="status"
      className="card px-6 py-12 text-center flex flex-col items-center justify-center"
    >
      <div
        className="w-11 h-11 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] flex items-center justify-center mb-3"
        aria-hidden="true"
      >
        {icon}
      </div>
      <h2 className="text-sm font-semibold text-[var(--text-primary)]">{title}</h2>
      {description && (
        <p className="text-xs text-[var(--text-secondary)] mt-1 max-w-sm leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
