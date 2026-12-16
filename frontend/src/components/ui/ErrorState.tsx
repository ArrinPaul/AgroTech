import { useTranslation } from "react-i18next";
import { AlertCircle, RefreshCw } from "lucide-react";
import { Button } from "./Button";

export function ErrorState({
  title: titleProp,
  message,
  onRetry,
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
}) {
  const { t } = useTranslation();
  const title = titleProp ?? t("ui.unableToLoad");
  return (
    <div
      role="alert"
      className="card p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-[var(--status-danger-border)]"
      style={{ background: "var(--status-danger-bg)" }}
    >
      <div className="flex items-start gap-3">
        <AlertCircle
          size={18}
          className="flex-shrink-0 mt-0.5"
          style={{ color: "var(--status-danger-text)" }}
          aria-hidden="true"
        />
        <div>
          <p className="text-sm font-semibold" style={{ color: "var(--status-danger-text)" }}>
            {title}
          </p>
          <p className="text-xs mt-0.5 text-[var(--text-secondary)]">{message ?? t("errors.checkConnection")}</p>
        </div>
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          <RefreshCw size={14} aria-hidden="true" />
          {t("common.retry")}
        </Button>
      )}
    </div>
  );
}
