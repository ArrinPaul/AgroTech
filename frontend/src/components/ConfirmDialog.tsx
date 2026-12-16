import { useTranslation } from "react-i18next";
import { useEffect, useRef } from "react";
import { AlertTriangle } from "lucide-react";
import { useFocusTrap } from "../hooks/useFocusTrap";

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
}

export default function ConfirmDialog({ open, onClose, onConfirm, title, message, confirmLabel: confirmLabelProp }: ConfirmDialogProps) {
  const { t } = useTranslation();
  const confirmLabel = confirmLabelProp ?? t("ui.delete");
  const panelRef = useRef<HTMLDivElement>(null);
  useFocusTrap(open, panelRef);
  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center animate-fade-in" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-message">
      {/* Backdrop with blur */}
      <div
        className="fixed inset-0"
        style={{
          background: "rgba(0, 0, 0, 0.5)",
          backdropFilter: "blur(12px)",
          WebkitBackdropFilter: "blur(12px)",
        }}
        onClick={onClose}
        aria-hidden="true"
      />
      {/* Dialog panel */}
      <div
        ref={panelRef}
        tabIndex={-1}
        className="relative w-full max-w-sm mx-4 animate-scale-in"
        style={{
          background: "var(--surface)",
          border: "1px solid var(--border)",
          borderRadius: "var(--radius-lg)",
          boxShadow: "var(--shadow-lg)",
          padding: "1.5rem",
        }}
      >
        <div
          className="w-10 h-10 rounded-md border flex items-center justify-center mb-4"
          style={{
            background: "var(--status-danger-bg)",
            borderColor: "var(--status-danger-border)",
            color: "var(--status-danger-text)",
          }}
          aria-hidden="true"
        >
          <AlertTriangle size={20} />
        </div>

        <h3
          id="confirm-title"
          className="font-display"
          style={{
            fontSize: "1.125rem",
            fontWeight: 700,
            color: "var(--text-primary)",
            letterSpacing: "-0.02em",
            marginBottom: "0.5rem",
          }}
        >
          {title}
        </h3>
        <p
          id="confirm-message"
          style={{
            fontSize: "0.875rem",
            lineHeight: 1.6,
            color: "var(--text-secondary)",
            marginBottom: "1.75rem",
          }}
        >
          {message}
        </p>

        <div className="flex justify-end" style={{ gap: "0.75rem" }}>
          <button type="button" onClick={onClose} className="btn btn-secondary">
            {t("common.cancel")}
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className="btn btn-danger"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
