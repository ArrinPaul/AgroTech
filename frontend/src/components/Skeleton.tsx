import { useTranslation } from "react-i18next";
interface SkeletonProps {
    className?: string;
    style?: React.CSSProperties;
}

export function Skeleton({ className = "", style }: SkeletonProps) {
    return (
        <div
            className={`skeleton ${className}`}
            style={style}
            aria-hidden="true"
        />
    );
}

export function SkeletonCard() {
  const { t } = useTranslation();
    return (
        <div role="status" aria-label={t("common.loadingShort")} className="card relative overflow-hidden" style={{ padding: "1.25rem" }}>
            <div className="flex items-center" style={{ gap: "1rem" }}>
                <Skeleton className="w-12 h-12" style={{ borderRadius: "0.875rem" }} />
                <div className="flex-1" style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                    <Skeleton className="h-5 w-24" style={{ borderRadius: "0.5rem" }} />
                    <Skeleton className="h-3 w-36" style={{ borderRadius: "0.375rem" }} />
                </div>
            </div>
        </div>
    );
}

export function SkeletonTable({ rows = 5, cols = 4 }: { rows?: number; cols?: number }) {
  const { t } = useTranslation();
    return (
        <div role="status" aria-label={t("common.loadingShort")} className="card" style={{ overflow: "hidden" }}>
            {/* Header */}
            <div
                className="flex"
                style={{
                    padding: "0.75rem 1.25rem",
                    gap: "1.5rem",
                    background: "var(--surface-hover)",
                    borderBottom: "1px solid var(--border)",
                }}
            >
                {Array.from({ length: cols }).map((_, i) => (
                    <Skeleton key={i} className="h-4 w-24" />
                ))}
            </div>
            {/* Rows */}
            {Array.from({ length: rows }).map((_, r) => (
                <div
                    key={r}
                    className="flex"
                    style={{
                        padding: "0.875rem 1.25rem",
                        gap: "1.5rem",
                        borderBottom: "1px solid var(--border-light)",
                    }}
                >
                    {Array.from({ length: cols }).map((_, c) => (
                        <Skeleton key={c} className={`h-4 ${c === 0 ? "w-32" : "w-20"}`} />
                    ))}
                </div>
            ))}
        </div>
    );
}

const CHART_HEIGHTS = [65, 42, 88, 53, 76, 35];

export function SkeletonChart() {
  const { t } = useTranslation();
    return (
        <div role="status" aria-label={t("common.loadingShort")} className="card" style={{ padding: "1.25rem" }}>
            <Skeleton className="h-5 w-40" style={{ marginBottom: "1rem" }} />
            <div className="flex items-end" style={{ gap: "0.75rem", height: "160px" }}>
                {CHART_HEIGHTS.map((h, i) => (
                    <Skeleton
                        key={i}
                        className="flex-1"
                        style={{
                            height: `${h}%`,
                            borderRadius: "var(--radius-md) var(--radius-md) 0 0",
                        }}
                    />
                ))}
            </div>
        </div>
    );
}

/** A whole page while its code or data loads: title, three figures, a list. Same shape as most pages. */
export function SkeletonPage() {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t("common.loadingShort")} className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-9 w-64" style={{ borderRadius: "0.5rem" }} />
        <Skeleton className="h-4 w-80 max-w-full" style={{ borderRadius: "0.375rem" }} />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="card space-y-3 p-5">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-8 w-32" />
            <Skeleton className="h-3 w-20" />
          </div>
        ))}
      </div>
      <SkeletonTable rows={5} cols={4} />
    </div>
  );
}

/** A detail page (one item, one allocation): heading, then a wide card beside a narrow one. */
export function SkeletonDetail() {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t("common.loadingShort")} className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-9 w-72 max-w-full" style={{ borderRadius: "0.5rem" }} />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="card space-y-4 p-5 lg:col-span-2">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="flex justify-between gap-6">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-4 w-40" />
            </div>
          ))}
        </div>
        <div className="card space-y-3 p-5">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-20 w-full" />
        </div>
      </div>
    </div>
  );
}

/** A panel-sized placeholder for a chart or list that loads on its own. */
export function SkeletonBlock({ height = 200, label }: { height?: number; label?: string }) {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={label ?? t("common.loadingShort")} className="p-4">
      <Skeleton className="w-full" style={{ height, borderRadius: "0.5rem" }} />
    </div>
  );
}
