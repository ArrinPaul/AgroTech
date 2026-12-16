import { useTranslation } from "react-i18next";
import { useState, useMemo } from "react";
import { ClipboardList, Download } from "lucide-react";
import { useData } from "../contexts/DataContext";
import { useToast } from "../components/Toast";
import SearchBar from "../components/SearchBar";
import Pagination from "../components/Pagination";
import EmptyState from "../components/EmptyState";
import { SkeletonTable } from "../components/Skeleton";
import { PageHeader, Button } from "../components/ui";
import { usePagination } from "../hooks/usePagination";

const ACTION_COLORS: Record<string, string> = {
  CREATE_WAREHOUSE: "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300",
  UPDATE_WAREHOUSE: "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300",
  DELETE_WAREHOUSE: "bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300",
  CREATE_CROP: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900 dark:text-emerald-300",
  UPDATE_CROP: "bg-sky-100 text-sky-700 dark:bg-sky-900 dark:text-sky-300",
  DELETE_CROP: "bg-rose-100 text-rose-700 dark:bg-rose-900 dark:text-rose-300",
  CREATE_RESOURCE: "bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300",
  UPDATE_RESOURCE: "bg-cyan-100 text-cyan-700 dark:bg-cyan-900 dark:text-cyan-300",
  DELETE_RESOURCE: "bg-orange-100 text-orange-700 dark:bg-orange-900 dark:text-orange-300",
  ALLOCATION_CREATED: "bg-[var(--accent-subtle)] text-[var(--accent-text)]",
  ALLOCATION_DELETED: "bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300",
  UPDATE_CROP_STATUS: "bg-sky-100 text-sky-700 dark:bg-sky-900 dark:text-sky-300",
  RESTOCK_RESOURCE: "bg-teal-100 text-teal-700 dark:bg-teal-900 dark:text-teal-300",
  DEDUCT_RESOURCE: "bg-orange-100 text-orange-700 dark:bg-orange-900 dark:text-orange-300",
  LINK_RESOURCE: "bg-[var(--status-info-bg)] text-[var(--status-info-text)]",
  UNLINK_RESOURCE: "bg-[var(--status-info-bg)] text-[var(--status-info-text)]",
  SEED_DATA: "bg-lime-100 text-lime-700 dark:bg-lime-900 dark:text-lime-300",
};

// "crop" is the pre-rename name of "item"; older audit entries still carry it.
const ENTITY_FILTERS = ["ALL", "warehouse", "item", "crop", "resource", "allocation", "user"];

export default function AuditLogPage() {
  const { t } = useTranslation();
  const { auditLogs, isLoading } = useData();
  const { addToast } = useToast();
  const [search, setSearch] = useState("");
  const [entityFilter, setEntityFilter] = useState("ALL");

  const filtered = useMemo(() => {
    return auditLogs.filter((l) => {
      const matchSearch = !search ||
        (l.action ?? "").toLowerCase().includes(search.toLowerCase()) ||
        (l.performedByName ?? "").toLowerCase().includes(search.toLowerCase()) ||
        (l.entityType ?? "").toLowerCase().includes(search.toLowerCase());
      const matchEntity = entityFilter === "ALL" || l.entityType === entityFilter;
      return matchSearch && matchEntity;
    });
  }, [auditLogs, search, entityFilter]);

  const sorted = useMemo(() => [...filtered].sort((a, b) => b.timestamp - a.timestamp), [filtered]);

  const {
    paginatedData,
    currentPage,
    itemsPerPage,
    setPage,
    setItemsPerPage,
  } = usePagination(sorted, { initialPage: 1, itemsPerPage: 15 });

  function handleExport() {
    const headers = ["Timestamp", "Action", "Entity Type", "Performed By"];
    const rows = sorted.map(l => [
      new Date(l.timestamp).toLocaleString(),
      l.action.replace(/_/g, " "),
      l.entityType,
      l.performedByName ?? l.performedBy
    ]);
    const csvContent = [headers, ...rows]
      .map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `audit_log_${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    addToast(t("auditLog.auditLogExportedToCsv"), "success");
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("nav.auditLog")}
        description={`${sorted.length} of ${auditLogs.length} recorded operational events`}
        actions={
          <Button variant="secondary" onClick={handleExport}>
            <Download size={14} aria-hidden="true" />
            {t("auditLog.exportCsv")}
          </Button>
        }
      />

      {/* Filters */}
      <div className="flex gap-3 flex-wrap">
        <SearchBar
          placeholder={t("auditLog.searchLogs")}
          onSearch={(q) => { setSearch(q); setPage(1); }}
          delay={300}
          className="flex-1 min-w-48"
        />
        <div className="flex gap-1 flex-wrap">
          {ENTITY_FILTERS.map((f) => (
            <button key={f} type="button" aria-pressed={entityFilter === f} onClick={() => { setEntityFilter(f); setPage(1); }}
              className={`px-3 py-2 text-xs font-medium rounded-lg transition-colors capitalize ${entityFilter === f
                ? "bg-[var(--accent)] text-white"
                : "border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"}`}>
              {f}
            </button>
          ))}
        </div>
      </div>

      {isLoading && auditLogs.length === 0 ? (
        <SkeletonTable rows={6} cols={4} />
      ) : auditLogs.length === 0 ? (
        <EmptyState icon={<ClipboardList size={28} />} title={t("auditLog.noAuditEntriesYet")} description="Changes to warehouses, items, resources and allocations are recorded here." />
      ) : (
      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr style={{ borderBottom: "1px solid var(--border)", background: "var(--surface-hover)" }}>
              <th scope="col" className="text-left px-5 py-3.5 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>{t("auditLog.timestamp")}</th>
              <th scope="col" className="text-left px-5 py-3.5 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>{t("auditLog.action")}</th>
              <th scope="col" className="text-left px-5 py-3.5 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>{t("auditLog.entity")}</th>
              <th scope="col" className="text-left px-5 py-3.5 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>{t("auditLog.performedBy")}</th>
            </tr>
          </thead>
          <tbody>
            {paginatedData.items.length === 0 && (
              <tr><td colSpan={4} className="text-center py-10" style={{ color: "var(--text-muted)" }}>{t("auditLog.noLogsMatchYourFilters")}</td></tr>
            )}
            {paginatedData.items.map((l) => (
              <tr key={l._id} className="table-row" style={{ borderBottom: "1px solid var(--border-light)" }}>
                <td className="px-5 py-3 whitespace-nowrap" style={{ color: "var(--text-muted)" }}>
                  {new Date(l.timestamp).toLocaleDateString()} {new Date(l.timestamp).toLocaleTimeString()}
                </td>
                <td className="px-5 py-3">
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${ACTION_COLORS[l.action] ?? "bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300"}`}>
                    {(l.action ?? "").replace(/_/g, " ")}
                  </span>
                </td>
                <td className="px-5 py-3 capitalize" style={{ color: "var(--text-secondary)" }}>{l.entityType}</td>
                <td className="px-5 py-3" style={{ color: "var(--text-secondary)" }}>{l.performedByName ?? l.performedBy}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Pagination */}
        {paginatedData.totalPages > 1 && (
          <Pagination
            currentPage={currentPage}
            totalPages={paginatedData.totalPages}
            totalItems={paginatedData.totalItems}
            itemsPerPage={itemsPerPage}
            hasNext={paginatedData.hasNext}
            hasPrev={paginatedData.hasPrev}
            onPageChange={setPage}
            onItemsPerPageChange={setItemsPerPage}
            showItemsPerPage={true}
          />
        )}
      </div>
      )}
    </div>
  );
}
