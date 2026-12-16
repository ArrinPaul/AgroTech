import { useTranslation } from "react-i18next";
import { X } from "lucide-react";
import { KEYBOARD_SHORTCUTS } from "../hooks/useAccessibility";

/**
 * Skip navigation link for accessibility
 */
export function SkipNavLink() {
  const { t } = useTranslation();
  return (
    <a
      href="#main-content"
      className="sr-only focus:not-sr-only focus:absolute focus:top-0 focus:left-0 focus:z-50 focus:p-4 focus:bg-[var(--status-success-text)] focus:text-white focus:rounded-br-lg"
    >
      {t("a11y.skipToMain")}
    </a>
  );
}

/**
 * Component that provides live regions for announcements
 */
export function AriaLiveRegions() {
  return (
    <>
      <div
        id="aria-live-polite"
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      />
      <div
        id="aria-live-assertive"
        role="alert"
        aria-live="assertive"
        aria-atomic="true"
        className="sr-only"
      />
    </>
  );
}

/**
 * Keyboard shortcuts help dialog content
 */
export function KeyboardShortcutsHelp({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const categories = {
    Navigation: Object.entries(KEYBOARD_SHORTCUTS)
      .filter(([, v]) => v.action.startsWith("navigate_"))
      .map(([key, v]) => ({ key, description: v.description })),
    Actions: Object.entries(KEYBOARD_SHORTCUTS)
      .filter(([, v]) => !v.action.startsWith("navigate_"))
      .map(([key, v]) => ({ key, description: v.description })),
  };

  return (
    <div className="space-y-4" role="dialog" aria-label={t("a11y.keyboardShortcuts")}>
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-[var(--text-primary)] ">{t("a11y.keyboardShortcuts")}</h2>
        <button
          onClick={onClose}
          className="text-[var(--text-muted)] hover:text-[var(--text-secondary)] "
          aria-label={t("a11y.closeShortcuts")}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      {Object.entries(categories).map(([category, shortcuts]) => (
        <div key={category}>
          <h3 className="text-sm font-medium text-[var(--text-muted)] mb-2">{category}</h3>
          <div className="space-y-1">
            {shortcuts.map(({ key, description }) => (
              <div key={key} className="flex items-center justify-between text-sm py-1">
                <span className="text-[var(--text-secondary)] ">{description}</span>
                <kbd className="px-2 py-1 bg-[var(--surface-subtle)] border border-[var(--border)]  rounded text-xs font-mono text-[var(--text-secondary)] ">
                  {key.replace("ctrl", "Ctrl").replace("alt", "Alt").replace("shift", "Shift").replace("+", " + ")}
                </kbd>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
