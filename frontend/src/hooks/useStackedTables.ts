import { useEffect, type RefObject } from "react";

/**
 * Copies each column header's text onto the cells below it (`data-label`), so the
 * mobile CSS in index.css can show every table row as a card with labelled lines.
 * Runs for tables that exist now and for any that render later.
 */
export function useStackedTables(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = root.current;
    if (!el) return;

    const label = (table: HTMLTableElement) => {
      const heads = Array.from(table.querySelectorAll<HTMLTableCellElement>("thead th"));
      if (heads.length === 0) return;
      const names = heads.map((h) => h.textContent?.trim() ?? "");
      table.querySelectorAll<HTMLTableRowElement>("tbody tr").forEach((row) => {
        Array.from(row.cells).forEach((cell, i) => {
          // The first cell is the row's title; cells holding only buttons or links are actions.
          const clone = cell.cloneNode(true) as HTMLElement;
          clone.querySelectorAll("button, a").forEach((c) => c.remove());
          const onlyControls = !clone.textContent?.trim() && cell.querySelector("button, a");
          const name = i === 0 || onlyControls ? "" : (names[i] ?? "");
          if (cell.dataset.label !== name) cell.dataset.label = name;
        });
      });
    };
    const run = () => el.querySelectorAll("table").forEach((t) => label(t as HTMLTableElement));

    run();
    let frame = 0;
    const observer = new MutationObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(run);
    });
    observer.observe(el, { childList: true, subtree: true });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [root]);
}
