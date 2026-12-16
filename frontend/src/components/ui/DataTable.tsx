import { useTranslation } from "react-i18next";
import { useState, useMemo, type ReactNode } from "react";
import { ArrowUpDown, ArrowUp, ArrowDown } from "lucide-react";

export interface Column<T> {
  key: string;
  header: string;
  align?: "left" | "right";
  sortValue?: (row: T) => string | number;
  render: (row: T) => ReactNode;
  className?: string;
}

interface DataTableProps<T> {
  rows: T[];
  columns: Column<T>[];
  getRowKey: (row: T) => string;
  rowActions?: (row: T) => ReactNode;
  onRowClick?: (row: T) => void;
  stickyHeader?: boolean;
  defaultSort?: { key: string; dir: "asc" | "desc" };
  empty?: ReactNode;
  caption?: string;
}

export function DataTable<T>({
  rows,
  columns,
  getRowKey,
  rowActions,
  onRowClick,
  stickyHeader = true,
  defaultSort,
  empty,
  caption,
}: DataTableProps<T>) {
  const { t } = useTranslation();
  const [sort, setSort] = useState<{ key: string; dir: "asc" | "desc" } | null>(
    defaultSort ?? null
  );

  const sortedRows = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.key === sort.key);
    if (!col?.sortValue) return rows;
    const getVal = col.sortValue;
    return [...rows].sort((a, b) => {
      const av = getVal(a);
      const bv = getVal(b);
      const cmp =
        typeof av === "number" && typeof bv === "number"
          ? av - bv
          : String(av).localeCompare(String(bv));
      return sort.dir === "asc" ? cmp : -cmp;
    });
  }, [rows, columns, sort]);

  function toggleSort(key: string) {
    setSort((prev) => {
      if (!prev || prev.key !== key) return { key, dir: "asc" };
      if (prev.dir === "asc") return { key, dir: "desc" };
      return null;
    });
  }

  if (rows.length === 0 && empty) {
    return <>{empty}</>;
  }

  return (
    <div className="card overflow-hidden">
      <div className="overflow-x-auto max-h-[68vh]">
        <table className="w-full text-sm text-left border-collapse">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead
            className={stickyHeader ? "sticky top-0 z-10" : undefined}
            style={{ background: "var(--surface-subtle)" }}
          >
            <tr className="border-b border-[var(--border)]">
              {columns.map((col) => {
                const isSorted = sort?.key === col.key;
                const alignRight = col.align === "right";
                return (
                  <th
                    key={col.key}
                    scope="col"
                    className={`px-4 py-2.5 text-xs font-semibold text-[var(--text-secondary)] whitespace-nowrap ${
                      alignRight ? "text-right" : "text-left"
                    } ${col.className ?? ""}`}
                  >
                    {col.sortValue ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(col.key)}
                        className={`inline-flex items-center gap-1 hover:text-[var(--text-primary)] transition-colors ${
                          alignRight ? "flex-row-reverse" : ""
                        }`}
                      >
                        <span>{col.header}</span>
                        {isSorted ? (
                          sort.dir === "asc" ? (
                            <ArrowUp size={13} aria-hidden="true" />
                          ) : (
                            <ArrowDown size={13} aria-hidden="true" />
                          )
                        ) : (
                          <ArrowUpDown size={13} className="opacity-45" aria-hidden="true" />
                        )}
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                );
              })}
              {rowActions && (
                <th
                  scope="col"
                  className="px-4 py-2.5 text-xs font-semibold text-[var(--text-secondary)] text-right whitespace-nowrap"
                >
                  {t("common.actions")}
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-light)]">
            {sortedRows.map((row) => (
              <tr
                key={getRowKey(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={`table-row ${onRowClick ? "cursor-pointer" : ""}`}
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`px-4 py-3 text-[var(--text-primary)] ${
                      col.align === "right" ? "text-right tabular-nums" : "text-left"
                    } ${col.className ?? ""}`}
                  >
                    {col.render(row)}
                  </td>
                ))}
                {rowActions && (
                  <td
                    className="px-4 py-3 text-right whitespace-nowrap"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="inline-flex items-center justify-end gap-1">
                      {rowActions(row)}
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
