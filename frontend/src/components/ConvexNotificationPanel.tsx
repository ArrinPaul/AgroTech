import { useTranslation } from "react-i18next";
import { useState, useCallback } from "react";
import { Bell, X, Check, AlertTriangle, Info, CheckCircle, XCircle, Trash2, RefreshCw } from "lucide-react";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { useOrganization } from "../contexts/OrganizationContext";
import { useToast } from "./Toast";
import { getFriendlyErrorMessage } from "../utils/errors";
import type { Id } from "../../../convex/_generated/dataModel";

interface ConvexAlert {
  _id: Id<"alerts">;
  _creationTime: number;
  type: string;
  title: string;
  message: string;
  severity: string;
  read: boolean;
  dismissed: boolean;
  createdAt?: number;
}

const ALERT_ICONS: Record<string, typeof Info> = {
  CAPACITY_WARNING: AlertTriangle,
  DEPLETION_ALERT: XCircle,
  ALLOCATION_COMPLETE: CheckCircle,
  CROP_STATUS_CHANGE: Info,
  SYSTEM_ALERT: AlertTriangle,
  AI_RECOMMENDATION: Info,
};

const SEVERITY_STYLES: Record<string, string> = {
  critical: "bg-red-50 border-red-200 text-red-700 dark:bg-red-900/30 dark:border-red-700 dark:text-red-300",
  warning: "bg-amber-50 border-amber-200 text-amber-700 dark:bg-amber-900/30 dark:border-amber-700 dark:text-amber-300",
  info: "bg-blue-50 border-blue-200 text-blue-700 dark:bg-blue-900/30 dark:border-blue-700 dark:text-blue-300",
  success: "bg-green-50 border-green-200 text-green-700 dark:bg-green-900/30 dark:border-green-700 dark:text-green-300",
};

function formatRelativeTime(timestamp: number): string {
  const diff = Date.now() - timestamp;
  if (diff < 60000) return "Just now";
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
  if (diff < 604800000) return `${Math.floor(diff / 86400000)}d ago`;
  return new Date(timestamp).toLocaleDateString();
}

export default function ConvexNotificationPanel() {
  const { t } = useTranslation();
  const { selectedOrganization } = useOrganization();
  const [isOpen, setIsOpen] = useState(false);
  const [scanning, setScanning] = useState(false);
  const { addToast } = useToast();

  // Real-time Convex queries
  const alerts = useQuery(
    api.alerts.listAlerts,
    selectedOrganization ? { organizationId: selectedOrganization._id, limit: 50 } : "skip"
  );
  const unreadCount = useQuery(
    api.alerts.getUnreadCount,
    selectedOrganization ? { organizationId: selectedOrganization._id } : "skip"
  );

  // Mutations
  const markAsRead = useMutation(api.alerts.markAsRead);
  const markAllAsRead = useMutation(api.alerts.markAllAsRead);
  const dismissAlert = useMutation(api.alerts.dismissAlert);
  const deleteAlert = useMutation(api.alerts.deleteAlert);
  const clearDismissed = useMutation(api.alerts.clearDismissed);

  const scanAlerts = useMutation(api.alerts.scanAlerts);

  const attempt = useCallback(async (fn: () => Promise<unknown>) => {
    try {
      await fn();
    } catch (e) {
      addToast(getFriendlyErrorMessage(e), "error");
    }
  }, [addToast]);

  const handleMarkAsRead = useCallback((id: Id<"alerts">) => attempt(() => markAsRead({ id })), [attempt, markAsRead]);
  const handleDismiss = useCallback((id: Id<"alerts">) => attempt(() => dismissAlert({ id })), [attempt, dismissAlert]);
  const handleDelete = useCallback((id: Id<"alerts">) => attempt(() => deleteAlert({ id })), [attempt, deleteAlert]);

  const handleMarkAllAsRead = useCallback(() => {
    if (!selectedOrganization) return;
    return attempt(() => markAllAsRead({ organizationId: selectedOrganization._id }));
  }, [attempt, markAllAsRead, selectedOrganization]);

  const handleClearDismissed = useCallback(() => {
    if (!selectedOrganization) return;
    return attempt(() => clearDismissed({ organizationId: selectedOrganization._id }));
  }, [attempt, clearDismissed, selectedOrganization]);

  const handleScan = useCallback(async () => {
    if (!selectedOrganization) return;
    setScanning(true);
    try {
      const created = await scanAlerts({ organizationId: selectedOrganization._id });
      addToast(created > 0 ? `${created} new alert${created === 1 ? "" : "s"}` : "No new issues found", created > 0 ? "warning" : "success");
    } catch (e) {
      addToast(getFriendlyErrorMessage(e), "error");
    } finally {
      setScanning(false);
    }
  }, [addToast, scanAlerts, selectedOrganization]);

  const displayCount = unreadCount ?? 0;
  const alertList: ConvexAlert[] = (alerts ?? []) as ConvexAlert[];

  return (
    <div className="relative">
      {/* Bell Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="relative p-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] rounded-md transition-colors"
        aria-label={`Notifications${displayCount > 0 ? `, ${displayCount} unread` : ""}`}
      >
        <Bell size={18} aria-hidden="true" />
        {displayCount > 0 && (
          <span
            className="absolute -top-0.5 -right-0.5 text-white text-[10px] font-mono rounded-full h-4 min-w-[16px] px-1 flex items-center justify-center font-semibold"
            style={{ background: "var(--status-danger-text)" }}
          >
            {displayCount > 9 ? "9+" : displayCount}
          </span>
        )}
      </button>

      {/* Panel */}
      {isOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} aria-hidden="true" />
          <div
            className="absolute right-0 top-full mt-2 w-[380px] max-w-[calc(100vw-2rem)] card z-50 max-h-[480px] overflow-hidden flex flex-col"
            style={{ boxShadow: "var(--shadow-lg)" }}
          >
            {/* Header */}
            <div className="px-4 py-3 flex items-center justify-between flex-shrink-0" style={{ borderBottom: "1px solid var(--border)" }}>
              <h3 className="text-sm font-semibold flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
                {t("notifications.notifications")}
                {displayCount > 0 && (
                  <span
                    className="text-xs px-2 py-0.5 rounded-sm border font-mono"
                    style={{
                      background: "var(--status-danger-bg)",
                      color: "var(--status-danger-text)",
                      borderColor: "var(--status-danger-border)",
                    }}
                  >
                    {displayCount} new
                  </span>
                )}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleScan}
                  disabled={scanning}
                  className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] rounded disabled:opacity-50"
                  title={t("notifications.checkNow")}
                  aria-label={t("notifications.checkAlerts")}
                >
                  <RefreshCw size={14} className={scanning ? "animate-spin" : ""} />
                </button>
                {displayCount > 0 && (
                  <button
                    onClick={handleMarkAllAsRead}
                    className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    {t("notifications.markAllRead")}
                  </button>
                )}
                {alertList.some(a => a.dismissed) && (
                  <>
                    <span className="text-gray-300 dark:text-gray-600">|</span>
                    <button
                      onClick={handleClearDismissed}
                      className="text-xs text-red-600 dark:text-red-400 hover:underline"
                    >
                      {t("notifications.clearDismissed")}
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Alert List */}
            <div className="flex-1 overflow-y-auto">
              {alertList.length === 0 ? (
                <div className="p-8 text-center" style={{ color: "var(--text-muted)" }}>
                  <Bell size={28} className="mx-auto mb-2 opacity-30" />
                  <p className="text-sm font-medium">{t("notifications.allClear")}</p>
                  <p className="text-xs mt-1">{t("notifications.none")}</p>
                </div>
              ) : (
                alertList.map((alert) => {
                  const IconComponent = ALERT_ICONS[alert.type] || Info;
                  const severityStyle = SEVERITY_STYLES[alert.severity] || SEVERITY_STYLES.info;

                  return (
                    <div
                      key={alert._id}
                      className={`px-4 py-3 last:border-b-0 transition-colors ${
                        alert.dismissed
                          ? "opacity-50"
                          : !alert.read
                            ? "bg-blue-50/50 dark:bg-blue-900/10"
                            : ""
                      }`}
                      style={{ borderBottom: "1px solid var(--border)" }}
                    >
                      <div className="flex items-start gap-3">
                        <div className={`flex-shrink-0 p-1.5 rounded-lg ${severityStyle}`}>
                          <IconComponent size={14} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="text-sm font-medium truncate flex items-center gap-1.5" style={{ color: "var(--text-primary)" }}>
                              {alert.title}
                              {!alert.read && (
                                <span className="w-1.5 h-1.5 bg-blue-500 rounded-full flex-shrink-0" />
                              )}
                            </h4>
                            <div className="flex items-center gap-1 flex-shrink-0">
                              {!alert.read && (
                                <button
                                  onClick={() => handleMarkAsRead(alert._id)}
                                  className="p-1 text-green-600 dark:text-green-400 hover:bg-green-100 dark:hover:bg-green-900/30 rounded"
                                  title={t("notifications.markRead")}
                                >
                                  <Check size={12} />
                                </button>
                              )}
                              {!alert.dismissed && (
                                <button
                                  onClick={() => handleDismiss(alert._id)}
                                  className="p-1 text-gray-400 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-900/30 rounded"
                                  title={t("notifications.dismiss")}
                                >
                                  <X size={12} />
                                </button>
                              )}
                              <button
                                onClick={() => handleDelete(alert._id)}
                                className="p-1 text-gray-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 rounded"
                                title={t("common.delete")}
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>
                          <p className="text-xs mt-0.5 line-clamp-2" style={{ color: "var(--text-muted)" }}>
                            {alert.message}
                          </p>
                          <div className="flex items-center gap-2 mt-1.5">
                            <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${severityStyle}`}>
                              {alert.severity.toUpperCase()}
                            </span>
                            <span className="text-[10px] text-gray-400 dark:text-gray-500">
                              {formatRelativeTime(alert.createdAt ?? alert._creationTime)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
