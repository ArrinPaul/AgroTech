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
      .map(([key, v]) => ({ key, description: t(`shortcuts.${v.action}`) })),
    Actions: Object.entries(KEYBOARD_SHORTCUTS)
      .filter(([, v]) => !v.action.startsWith("navigate_"))
      .map(([key, v]) => ({ key, description: t(`shortcuts.${v.action}`) })),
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
          <h3 className="text-sm font-medium text-[var(--text-muted)] mb-2">{t(category === "Navigation" ? "shortcuts.groupNavigation" : "shortcuts.groupActions")}</h3>
          <div className="space-y-1">
            {shortcuts.map(({ key, description }) => (
              <div key={key} className="flex items-center justify-between text-sm py-1">
                <span className="text-[var(--text-secondary)] ">{description}</span>
                <span className="flex items-center gap-1">
                  {key.split("+").map((part) => (
                    <kbd
                      key={part}
                      className="min-w-6 rounded-md border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-1.5 py-0.5 text-center font-mono text-xs text-[var(--text-secondary)]"
                    >
                      {part.length === 1 ? part.toUpperCase() : part.charAt(0).toUpperCase() + part.slice(1)}
                    </kbd>
                  ))}
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
