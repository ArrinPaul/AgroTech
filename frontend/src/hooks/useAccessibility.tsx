import { useEffect, useCallback, useRef } from "react";

/**
 * Keyboard shortcut definitions for the application
 */
export const KEYBOARD_SHORTCUTS = {
  // Navigation
  "alt+d": { action: "navigate_dashboard", description: "Go to Dashboard" },
  "alt+w": { action: "navigate_warehouses", description: "Go to Warehouses" },
  "alt+c": { action: "navigate_items", description: "Go to Items" },
  "alt+r": { action: "navigate_resources", description: "Go to Resources" },
  "alt+a": { action: "navigate_allocations", description: "Go to Allocations" },
  "alt+i": { action: "navigate_ai_insights", description: "Go to AI Insights" },
  "alt+l": { action: "navigate_audit_log", description: "Go to Audit Log" },
  "alt+p": { action: "navigate_reports", description: "Go to Reports" },

  // Actions
  "ctrl+n": { action: "create_new", description: "Create new item" },
  "ctrl+s": { action: "save", description: "Save current form" },
  "ctrl+f": { action: "focus_search", description: "Focus search bar" },
  "ctrl+shift+e": { action: "export_csv", description: "Export to CSV" },
  "escape": { action: "close_modal", description: "Close modal/dialog" },
  "ctrl+a": { action: "select_all", description: "Select all items" },
  "delete": { action: "delete_selected", description: "Delete selected items" },
  "?": { action: "show_shortcuts", description: "Show keyboard shortcuts" },
} as const;

type ShortcutAction = (typeof KEYBOARD_SHORTCUTS)[keyof typeof KEYBOARD_SHORTCUTS]["action"];

/**
 * Hook for global keyboard shortcuts with focus management
 */
export function useGlobalKeyboardShortcuts(
  handlers: Partial<Record<ShortcutAction, () => void>>
) {
  const handlersRef = useRef(handlers);
  useEffect(() => { handlersRef.current = handlers; });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't intercept when typing in inputs (unless it's Escape)
      const target = e.target as HTMLElement;
      const isInput = target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT";
      if (isInput && e.key !== "Escape") return;

      // Build key combo string
      const parts: string[] = [];
      if (e.ctrlKey || e.metaKey) parts.push("ctrl");
      if (e.shiftKey) parts.push("shift");
      if (e.altKey) parts.push("alt");
      parts.push(e.key.toLowerCase());
      const combo = parts.join("+");

      const shortcut = KEYBOARD_SHORTCUTS[combo as keyof typeof KEYBOARD_SHORTCUTS];
      if (shortcut) {
        const handler = handlersRef.current[shortcut.action];
        if (handler) {
          e.preventDefault();
          e.stopPropagation();
          handler();
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);
}

/**
 * Focus trap for modals and dialogs
 */
export function useFocusTrap(isActive: boolean) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isActive || !containerRef.current) return;

    const container = containerRef.current;
    const focusableElements = container.querySelectorAll(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    const firstFocusable = focusableElements[0] as HTMLElement;
    const lastFocusable = focusableElements[focusableElements.length - 1] as HTMLElement;

    // Focus first element
    firstFocusable?.focus();

    const handleTab = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;

      if (e.shiftKey) {
        if (document.activeElement === firstFocusable) {
          e.preventDefault();
          lastFocusable?.focus();
        }
      } else {
        if (document.activeElement === lastFocusable) {
          e.preventDefault();
          firstFocusable?.focus();
        }
      }
    };

    container.addEventListener("keydown", handleTab);
    return () => container.removeEventListener("keydown", handleTab);
  }, [isActive]);

  return containerRef;
}

/**
 * Live region announcer for screen readers
 */
export function useAnnouncer() {
  const announce = useCallback((message: string, priority: "polite" | "assertive" = "polite") => {
    const region = document.getElementById(`aria-live-${priority}`);
    if (region) {
      region.textContent = "";
      // Force DOM re-render for screen readers
      requestAnimationFrame(() => {
        region.textContent = message;
      });
    }
  }, []);

  return { announce };
}
