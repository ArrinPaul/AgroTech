import { useTranslation } from "react-i18next";
import { useState, useMemo, useId } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Plus, AlertTriangle, CheckCircle, Eye, Download, CheckSquare, Sparkles, ArrowLeftRight } from "lucide-react";
import { useData } from "../contexts/DataContext";
import { useOrganization } from "../contexts/OrganizationContext";
import { useToast } from "../components/Toast";
import { usePagination } from "../hooks/usePagination";
import { validateNumberRange } from "../utils/security";
import { getFriendlyErrorMessage } from "../utils/errors";
import { exportToExcel } from "../utils/exportUtils";
import { getDomainConfig } from "../config/domain";
import Modal from "../components/Modal";
import { usePageShortcut } from "../hooks/useAccessibility";
import { useDeferredDelete } from "../hooks/useDeferredDelete";
import ConfirmDialog from "../components/ConfirmDialog";
import { SavedViewsBar } from "../components/SavedViewsBar";
import SearchBar from "../components/SearchBar";
import Pagination from "../components/Pagination";
import EmptyState from "../components/EmptyState";
import { SkeletonTable } from "../components/Skeleton";
import { PageHeader, Button, ActionMenu, ActionMenuItem } from "../components/ui";
import type { Allocation } from "../types";

function NewAllocationForm({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const { items, warehouses, itemResources, resources, allocations, allocate, recommendWarehouse } = useData();
  const { addToast } = useToast();
  const uid = useId();
  const [itemId, setItemId] = useState("");
  const [warehouseId, setWarehouseId] = useState("");
  const [binId, setBinId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [batchNumber, setBatchNumber] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const warehouseBins = useQuery(
    api.storageBins.listBinsByWarehouse,
    warehouseId ? { warehouseId: warehouseId as Id<"warehouses"> } : "skip"
  );

  const selectedItem = items.find((c) => c._id === itemId);
  const selectedWarehouse = warehouses.find((w) => w._id === warehouseId);
  const qty = Number(quantity);

  const remainingCapacity = selectedWarehouse
    ? selectedWarehouse.totalCapacity - selectedWarehouse.usedCapacity
    : null;

  const resourceChecks = selectedItem
    ? itemResources
      .filter((cr) => cr.itemId === selectedItem._id)
      .map((cr) => {
        const res = resources.find((r) => r._id === cr.resourceId);
        const needed = cr.requiredQuantity * qty;
        return { name: res?.name ?? cr.resourceId, needed, available: res?.stockQuantity ?? 0, ok: (res?.stockQuantity ?? 0) >= needed };
      })
    : [];

  const alreadyAllocated = selectedItem
    ? allocations.filter((a) => a.itemId === selectedItem._id).reduce((s, a) => s + a.allocatedQuantity, 0)
    : 0;
  const unallocated = selectedItem ? selectedItem.quantity - alreadyAllocated : null;
  const itemQtyOk = unallocated === null || qty <= unallocated;

  const capacityOk = remainingCapacity !== null && qty > 0 && qty <= remainingCapacity;
  const resourcesOk = resourceChecks.every((r) => r.ok);
  const canSubmit = itemId && warehouseId && qty > 0 && capacityOk && resourcesOk && itemQtyOk;

  // Smart warehouse recommendations (least utilized warehouses that fit the quantity)
  const recommendations = itemId && qty > 0 ? recommendWarehouse(itemId, qty) : [];

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const newErrors: Record<string, string> = {};
    if (!itemId) newErrors.item = "Select a item";
    if (!warehouseId) newErrors.warehouse = "Select a warehouse";
    const qtyValid = validateNumberRange(qty, 1, 1000000, "Quantity");
    if (!qtyValid.valid) newErrors.quantity = qtyValid.error!;
    setErrors(newErrors);
    if (Object.keys(newErrors).length > 0) return;

    setIsSubmitting(true);
    try {
      const expiresAt = expiryDate ? new Date(expiryDate).getTime() : undefined;
      const err = await allocate(itemId, warehouseId, qty, {
        batchNumber: batchNumber.trim() || undefined,
        expiresAt: expiresAt && Number.isFinite(expiresAt) ? expiresAt : undefined,
        binId: binId || undefined,
      });
      if (err) { addToast(err, "error"); return; }
      addToast(t("allocations.allocationCreatedSuccessfully"), "success");
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor={`${uid}-item`} className="block text-[13px] font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>{t("allocations.selectItem")}</label>
        <select id={`${uid}-item`} required aria-invalid={!!errors.item} value={itemId} onChange={(e) => { setItemId(e.target.value); if (errors.item) setErrors(p => ({ ...p, item: "" })); }}
          className="input">
          <option value="">{t("allocations.chooseAItem")}</option>
          {items.map((c) => {
            const left = c.quantity - allocations.filter((a) => a.itemId === c._id).reduce((s, a) => s + a.allocatedQuantity, 0);
            return <option key={c._id} value={c._id} disabled={left <= 0}>{c.name} ({left} of {c.quantity} unallocated, {c.status})</option>;
          })}
        </select>
        {errors.item && <p role="alert" className="mt-1 text-sm text-[var(--status-danger-text)]">{errors.item}</p>}
      </div>

      <div>
        <label htmlFor={`${uid}-wh`} className="block text-[13px] font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>{t("allocations.selectWarehouse")}</label>
        <select id={`${uid}-wh`} required aria-invalid={!!errors.warehouse} value={warehouseId} onChange={(e) => { setWarehouseId(e.target.value); if (errors.warehouse) setErrors(p => ({ ...p, warehouse: "" })); }}
          className="input">
          <option value="">{t("allocations.chooseAWarehouse")}</option>
          {warehouses.map((w) => {
            const avail = w.totalCapacity - w.usedCapacity;
            const pct = w.totalCapacity > 0 ? Math.round((w.usedCapacity / w.totalCapacity) * 100) : 0;
            return (
              <option key={w._id} value={w._id}>
                {w.name} — {avail} units free ({pct}% used)
              </option>
            );
          })}
        </select>
        {errors.warehouse && <p role="alert" className="mt-1 text-sm text-[var(--status-danger-text)]">{errors.warehouse}</p>}
        {selectedWarehouse && (
          <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>
            {t("allocations.available")} <strong>{remainingCapacity?.toLocaleString()}</strong> units
          </p>
        )}
      </div>

      <div>
        <label htmlFor={`${uid}-qty`} className="block text-[13px] font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>{t("allocations.quantity")}</label>
        <input id={`${uid}-qty`} aria-invalid={!!errors.quantity} required type="number" min={1} value={quantity} onChange={(e) => { setQuantity(e.target.value); if (errors.quantity) setErrors(p => ({ ...p, quantity: "" })); }}
          className={`input ${errors.quantity ? "input-error" : ""}`}
          placeholder={t("allocations.enterQuantityToAllocate")} />
        {errors.quantity && <p role="alert" className="mt-1 text-sm text-[var(--status-danger-text)]">{errors.quantity}</p>}
        {selectedItem && unallocated !== null && (
          <p className={`text-xs mt-1 ${itemQtyOk ? "" : "text-[var(--status-danger-text)]"}`} style={itemQtyOk ? { color: "var(--text-muted)" } : undefined}>
            {itemQtyOk
              ? <>{t("allocations.unallocated")} {selectedItem.name}: <strong>{unallocated.toLocaleString()}</strong> units</>
              : `Only ${unallocated} units of ${selectedItem.name} are left to allocate`}
          </p>
        )}
      </div>

      {/* AI recommendations */}
      {recommendations.length > 0 && (
        <div className="rounded-lg px-3 py-2.5 space-y-1.5" style={{ background: "var(--surface-hover)" }}>
          <p className="text-xs font-medium flex items-center gap-1.5" style={{ color: "var(--text-secondary)" }}>
            <Sparkles size={12} /> {t("allocations.recommendedWarehouses")}
          </p>
          {recommendations.map((r) => (
            <button
              type="button"
              key={r.warehouse._id}
              onClick={() => setWarehouseId(r.warehouse._id)}
              className={`w-full flex items-center justify-between text-left text-xs rounded-md px-2 py-1.5 transition-colors hover:bg-[var(--surface)] ${warehouseId === r.warehouse._id ? "ring-1 ring-[var(--brand-500)]" : ""}`}
            >
              <span style={{ color: "var(--text-primary)" }}>{r.warehouse.name} <span style={{ color: "var(--text-muted)" }}>· {r.reason}</span></span>
              <span style={{ color: "var(--text-muted)" }}>{r.utilization}% used · {r.remainingCapacity.toLocaleString()} free</span>
            </button>
          ))}
        </div>
      )}

      {/* Capacity check */}
      {selectedWarehouse && qty > 0 && (
        <div className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${capacityOk ? "bg-[var(--status-success-bg)]  text-[var(--status-success-text)] " : "bg-[var(--status-danger-bg)]  text-[var(--status-danger-text)] "}`}>
          {capacityOk ? <CheckCircle size={14} /> : <AlertTriangle size={14} />}
          {capacityOk
            ? `Capacity OK — ${remainingCapacity! - qty} units will remain`
            : `Insufficient capacity — only ${remainingCapacity} units available`}
        </div>
      )}

      {/* Resource checks */}
      {resourceChecks.length > 0 && qty > 0 && (
        <div className="space-y-1">
          <p className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>{t("allocations.resourceRequirements")}</p>
          {resourceChecks.map((rc) => (
            <div key={rc.name} className={`flex items-center justify-between rounded-lg px-3 py-1.5 text-xs ${rc.ok ? "bg-[var(--status-success-bg)]  text-[var(--status-success-text)] " : "bg-[var(--status-danger-bg)]  text-[var(--status-danger-text)] "}`}>
              <span className="flex items-center gap-1.5">
                {rc.ok ? <CheckCircle size={12} /> : <AlertTriangle size={12} />}
                {rc.name}
              </span>
              <span>{t("allocations.need")} {rc.needed} / Have {rc.available}</span>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor={`${uid}-batch`} className="block text-[13px] font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>{t("allocations.batchLotOptional")}</label>
          <input id={`${uid}-batch`} value={batchNumber} onChange={(e) => setBatchNumber(e.target.value)} className="input" placeholder={t("allocations.eGLot2026A")} />
        </div>
        <div>
          <label htmlFor={`${uid}-exp`} className="block text-[13px] font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>{t("allocations.expiryDateOptional")}</label>
          <input id={`${uid}-exp`} type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className="input" />
        </div>
      </div>

      {warehouseBins && warehouseBins.length > 0 && (
        <div>
          <label htmlFor={`${uid}-bin`} className="block text-[13px] font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>{t("allocations.storageBinZoneOptional")}</label>
          <select id={`${uid}-bin`} value={binId} onChange={(e) => setBinId(e.target.value)} className="input">
            <option value="">{t("allocations.noSpecificBin")}</option>
            {warehouseBins.map((b) => (
              <option key={b._id} value={b._id}>{b.code}{b.zone ? ` (${b.zone})` : ""}</option>
            ))}
          </select>
        </div>
      )}

      <div className="flex justify-end gap-3 pt-2">
        <button type="button" onClick={onClose} className="btn btn-secondary">{t("common.cancel")}</button>
        <button type="submit" disabled={!canSubmit || isSubmitting}
          className="btn btn-primary disabled:opacity-40 flex items-center gap-2">
          {isSubmitting && <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>}
          Allocate
        </button>
      </div>
    </form>
  );
}

function TransferForm({
  initialFromName,
  initialToName,
  initialQty,
  onClose,
}: {
  initialFromName?: string;
  initialToName?: string;
  initialQty?: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { items, warehouses, allocations } = useData();
  const { currentOrgId } = useOrganization();
  const { addToast } = useToast();
  const createTransfer = useMutation(api.transfers.createTransfer);
  const uid = useId();

  const [fromWarehouseId, setFromWarehouseId] = useState<string>(
    () => warehouses.find((w) => w.name === initialFromName)?._id ?? ""
  );
  const [toWarehouseId, setToWarehouseId] = useState<string>(
    () => warehouses.find((w) => w.name === initialToName)?._id ?? ""
  );
  const [itemId, setItemId] = useState<string>("");
  const [quantity, setQuantity] = useState<string>(initialQty ?? "");
  const [notes, setNotes] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const availableByItem = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of allocations) {
      if (a.warehouseId !== fromWarehouseId) continue;
      const targetId = a.itemId;
      if (!targetId) continue;
      map.set(targetId, (map.get(targetId) ?? 0) + a.allocatedQuantity);
    }
    return map;
  }, [allocations, fromWarehouseId]);

  const toWh = warehouses.find((w) => w._id === toWarehouseId);
  const toFree = toWh ? toWh.totalCapacity - toWh.usedCapacity : 0;
  const maxInSource = itemId ? availableByItem.get(itemId) ?? 0 : 0;
  const qty = Number(quantity);
  const canSubmit =
    Boolean(currentOrgId && itemId && fromWarehouseId && toWarehouseId && fromWarehouseId !== toWarehouseId) &&
    Number.isFinite(qty) &&
    qty > 0 &&
    qty <= maxInSource &&
    qty <= toFree;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!currentOrgId || !canSubmit) return;
    setIsSubmitting(true);
    try {
      await createTransfer({
        organizationId: currentOrgId,
        itemId: itemId as Id<"items">,
        fromWarehouseId: fromWarehouseId as Id<"warehouses">,
        toWarehouseId: toWarehouseId as Id<"warehouses">,
        quantity: qty,
        notes: notes.trim() || undefined,
      });
      addToast(t("allocations.transferOrderCreatedInTransit"), "success");
      onClose();
    } catch (err) {
      addToast(getFriendlyErrorMessage(err), "error");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor={`${uid}-from`} className="block text-[13px] font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>
          {t("allocations.sourceWarehouse")}
        </label>
        <select id={`${uid}-from`} required value={fromWarehouseId} onChange={(e) => { setFromWarehouseId(e.target.value); setItemId(""); }} className="input">
          <option value="">{t("allocations.chooseSource")}</option>
          {warehouses.map((w) => (
            <option key={w._id} value={w._id}>{w.name} ({w.usedCapacity}/{w.totalCapacity} used)</option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor={`${uid}-item`} className="block text-[13px] font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>
          {t("allocations.itemToTransfer")}
        </label>
        <select id={`${uid}-item`} required value={itemId} onChange={(e) => setItemId(e.target.value)} className="input" disabled={!fromWarehouseId}>
          <option value="">{t("allocations.chooseItem")}</option>
          {items
            .filter((c) => (availableByItem.get(c._id) ?? 0) > 0)
            .map((c) => (
              <option key={c._id} value={c._id}>{c.name} ({availableByItem.get(c._id)} in source)</option>
            ))}
        </select>
      </div>

      <div>
        <label htmlFor={`${uid}-to`} className="block text-[13px] font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>
          {t("allocations.destinationWarehouse")}
        </label>
        <select id={`${uid}-to`} required value={toWarehouseId} onChange={(e) => setToWarehouseId(e.target.value)} className="input">
          <option value="">{t("allocations.chooseDestination")}</option>
          {warehouses
            .filter((w) => w._id !== fromWarehouseId)
            .map((w) => (
              <option key={w._id} value={w._id}>{w.name} ({w.totalCapacity - w.usedCapacity} free)</option>
            ))}
        </select>
      </div>

      <div>
        <label htmlFor={`${uid}-qty`} className="block text-[13px] font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>
          {t("allocations.quantity")}
        </label>
        <input id={`${uid}-qty`} required type="number" min={1} value={quantity} onChange={(e) => setQuantity(e.target.value)} className="input" placeholder={t("allocations.eG50")} />
        {itemId && toWarehouseId && (
          <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>
            {t("allocations.availableInSource")} {maxInSource.toLocaleString()} · Destination free capacity: {toFree.toLocaleString()}
          </p>
        )}
      </div>

      <div>
        <label htmlFor={`${uid}-notes`} className="block text-[13px] font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>
          {t("allocations.notesOptional")}
        </label>
        <input id={`${uid}-notes`} value={notes} onChange={(e) => setNotes(e.target.value)} className="input" placeholder={t("allocations.eGRebalancingOverloadedSilo")} />
      </div>

      <div className="flex justify-end gap-3 pt-2">
        <button type="button" onClick={onClose} className="btn btn-secondary">{t("common.cancel")}</button>
        <button type="submit" disabled={!canSubmit || isSubmitting} className="btn btn-primary disabled:opacity-40">
          {isSubmitting ? "Creating…" : "Create transfer"}
        </button>
      </div>
    </form>
  );
}

export default function AllocationsPage() {
  const { t } = useTranslation();
  const { allocations: allAllocations, deallocate, isLoading } = useData();
  const { hidden, deleteWithUndo } = useDeferredDelete();
  const allocations = useMemo(() => allAllocations.filter((a) => !hidden.has(a._id)), [allAllocations, hidden]);
  const { currentOrgId, selectedOrganization } = useOrganization();
  const domain = getDomainConfig(selectedOrganization?.industry, selectedOrganization?.customDomainConfig);
  const { addToast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<"newest" | "fefo">("newest");
  const [now] = useState(() => Date.now());
  const [tab, setTab] = useState<"allocations" | "transfers">("allocations");
  const [createOpen, setCreateOpen] = useState(false);
  usePageShortcut("n", () => setCreateOpen(true));
  const [transferOpen, setTransferOpen] = useState(() => Boolean(searchParams.get("transferFrom")));
  const [deallocateTarget, setDeallocateTarget] = useState<Allocation | null>(null);
  const [bulkSelectMode, setBulkSelectMode] = useState(false);
  const [selectedAllocations, setSelectedAllocations] = useState<Set<string>>(new Set());

  const transfers = useQuery(
    api.transfers.listTransfers,
    currentOrgId ? { organizationId: currentOrgId } : "skip"
  );
  const allBins = useQuery(
    api.storageBins.listBins,
    currentOrgId ? { organizationId: currentOrgId } : "skip"
  );
  const receiveTransferMutation = useMutation(api.transfers.receiveTransfer);
  const cancelTransferMutation = useMutation(api.transfers.cancelTransfer);

  async function handleReceiveTransfer(id: Id<"transfers">) {
    try {
      await receiveTransferMutation({ id });
      addToast(t("allocations.transferReceivedIntoDestinationWarehouse"), "success");
    } catch (err) {
      addToast(getFriendlyErrorMessage(err), "error");
    }
  }

  async function handleCancelTransfer(id: Id<"transfers">) {
    try {
      await cancelTransferMutation({ id });
      addToast(t("allocations.transferCancelledAndStockRestored"), "info");
    } catch (err) {
      addToast(getFriendlyErrorMessage(err), "error");
    }
  }

  // Memoized filtered + sorted
  const sorted = useMemo(() => {
    const filtered = allocations.filter((a) =>
      !search ||
      (a.itemName ?? "").toLowerCase().includes(search.toLowerCase()) ||
      (a.warehouseName ?? "").toLowerCase().includes(search.toLowerCase()) ||
      (a.batchNumber ?? "").toLowerCase().includes(search.toLowerCase())
    );
    if (sortBy === "fefo") {
      return [...filtered].sort((a, b) => {
        if (a.expiresAt && b.expiresAt) return a.expiresAt - b.expiresAt;
        if (a.expiresAt) return -1;
        if (b.expiresAt) return 1;
        return b.createdAt - a.createdAt;
      });
    }
    return [...filtered].sort((a, b) => b.createdAt - a.createdAt);
  }, [allocations, search, sortBy]);

  // Pagination
  const {
    paginatedData,
    currentPage,
    itemsPerPage,
    setPage,
    setItemsPerPage,
  } = usePagination(sorted, { initialPage: 1, itemsPerPage: 10 });

  async function handleDeallocate() {
    if (!deallocateTarget) return;
    deleteWithUndo({ ids: [deallocateTarget._id], message: t("allocations.allocationRemovedCapacityAndResources"), run: deallocate });
  }

  // Bulk operations
  function toggleSelection(id: string) {
    setSelectedAllocations(prev => {
      const s = new Set(prev);
      if (s.has(id)) s.delete(id); else s.add(id);
      return s;
    });
  }

  function toggleSelectAll() {
    if (selectedAllocations.size === paginatedData.items.length) {
      setSelectedAllocations(new Set());
    } else {
      setSelectedAllocations(new Set(paginatedData.items.map(a => a._id)));
    }
  }

  async function handleBulkDeallocate() {
    deleteWithUndo({ ids: [...selectedAllocations], message: t("allocations.deallocatedCount", { count: selectedAllocations.size }), run: deallocate });
    setSelectedAllocations(new Set());
    setBulkSelectMode(false);
  }

  // CSV Export
  function handleExport() {
    const headers = ["Item", "Warehouse", "Quantity", "Allocated By", "Date"];
    const rows = sorted.map(a => [
      a.itemName ?? a.itemId,
      a.warehouseName ?? a.warehouseId,
      a.allocatedQuantity.toString(),
      a.createdByName ?? a.createdBy,
      new Date(a.createdAt).toLocaleDateString()
    ]);
    const csvContent = [headers, ...rows]
      .map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `allocations_${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    addToast(t("allocations.allocationsExportedToCsv"), "success");
  }

  function handleExportExcel() {
    const headers = [domain.terms.item, domain.terms.warehouse, "Quantity", "Allocated By", "Date"];
    const rows = sorted.map((a) => [
      a.itemName ?? a.itemId,
      a.warehouseName ?? a.warehouseId,
      a.allocatedQuantity,
      a.createdByName ?? a.createdBy,
      new Date(a.createdAt).toLocaleDateString(),
    ]);
    exportToExcel(headers, rows, `allocations_${new Date().toISOString().split("T")[0]}`);
    addToast(t("common.exportedExcel", { what: domain.terms.allocations }), "success");
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={domain.terms.allocations}
        description={`${sorted.length} of ${allocations.length} ${domain.terms.allocations.toLowerCase()}${bulkSelectMode && selectedAllocations.size > 0 ? ` — ${selectedAllocations.size} selected` : ""}`}
        actions={
          <>
            <ActionMenu label={t("common.more")}>
            <ActionMenuItem onClick={handleExport}>
              <Download size={14} aria-hidden="true" />
              {t("auditLog.exportCsv")}
            </ActionMenuItem>
            <ActionMenuItem onClick={handleExportExcel}>
              <Download size={14} aria-hidden="true" />
              {t("allocations.exportExcel")}
            </ActionMenuItem>
            <ActionMenuItem onClick={() => setTransferOpen(true)}>
              <ArrowLeftRight size={14} aria-hidden="true" />
              {t("allocations.transferStock")}
            </ActionMenuItem>
            </ActionMenu>
            <Button
              variant={bulkSelectMode ? "primary" : "secondary"}
              onClick={() => { setBulkSelectMode(!bulkSelectMode); setSelectedAllocations(new Set()); }}
            >
              <CheckSquare size={14} aria-hidden="true" />
              {bulkSelectMode ? "Cancel selection" : "Bulk select"}
            </Button>
            <Button variant="primary" onClick={() => setCreateOpen(true)}>
              <Plus size={14} aria-hidden="true" />
              {t("allocations.new")} {domain.terms.allocation}
            </Button>
          </>
        }
      />

      <div className="flex gap-2 border-b border-[var(--border)] pb-2">
        <button
          type="button"
          onClick={() => setTab("allocations")}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
 tab === "allocations" ? "bg-[var(--accent)] text-[var(--on-accent)]" : "text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
          }`}
        >
          {domain.terms.allocations} ({allocations.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("transfers")}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
 tab === "transfers" ? "bg-[var(--accent)] text-[var(--on-accent)]" : "text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
          }`}
        >
          {t("allocations.transferOrders")} ({transfers?.length ?? 0})
        </button>
      </div>

      {tab === "transfers" ? (
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr style={{ background: "var(--surface-subtle)", borderBottom: "1px solid var(--border)" }}>
                <th className="text-left px-5 py-3 text-xs font-semibold text-[var(--text-muted)]">{t("customFieldsPage.item")}</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-[var(--text-muted)]">{t("allocations.route")}</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-[var(--text-muted)]">{t("itemDetail.quantity")}</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-[var(--text-muted)]">{t("allocationDetail.status")}</th>
                <th className="text-right px-5 py-3 text-xs font-semibold text-[var(--text-muted)]">{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {(transfers ?? []).length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center py-10 text-[var(--text-muted)]">
                    No transfer orders yet. Click "Transfer stock" to move inventory between warehouses.
                  </td>
                </tr>
              ) : (
                (transfers ?? []).map((tr) => (
                  <tr key={tr._id} style={{ borderBottom: "1px solid var(--border-light)" }}>
                    <td className="px-5 py-3.5 font-medium text-[var(--text-primary)]">{tr.itemName}</td>
                    <td className="px-5 py-3.5 text-[var(--text-secondary)]">{tr.fromWarehouseName} → {tr.toWarehouseName}</td>
                    <td className="px-5 py-3.5 font-mono tabular-nums text-[var(--text-primary)]">{tr.quantity.toLocaleString()}</td>
                    <td className="px-5 py-3.5">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
 tr.status === "RECEIVED"
                          ? "bg-[var(--status-success-bg)] text-[var(--status-success-text)]  "
                          : tr.status === "CANCELLED"
                            ? "bg-[var(--surface-subtle)] text-[var(--text-secondary)]  "
                            : "bg-[var(--status-warning-bg)] text-[var(--status-warning-text)]  "
                      }`}>
                        {tr.status === "IN_TRANSIT" ? "In transit" : tr.status === "RECEIVED" ? "Received" : "Cancelled"}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {tr.status === "IN_TRANSIT" && (
                        <div className="flex justify-end gap-2">
                          <button type="button" onClick={() => handleReceiveTransfer(tr._id)} className="btn btn-primary text-xs py-1 px-2.5">
                            {t("allocations.receive")}
                          </button>
                          <button type="button" onClick={() => handleCancelTransfer(tr._id)} className="btn btn-secondary text-xs py-1 px-2.5">
                            {t("common.cancel")}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
      <>

      {/* Bulk Actions Bar */}
      {bulkSelectMode && selectedAllocations.size > 0 && (
        <div className="bg-[var(--status-info-bg)] border border-[var(--status-info-border)]  rounded-lg p-4">
          <div className="flex items-center justify-between">
            <span className="text-sm text-[var(--status-info-text)] ">
              {selectedAllocations.size} allocations selected
            </span>
            <button onClick={handleBulkDeallocate}
              className="px-3 py-1 text-xs bg-[var(--status-danger-bg)] text-[var(--status-danger-text)]  rounded-md hover:bg-[var(--status-danger-bg)] ">
              {t("allocations.deallocateAll")}
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
        <SearchBar
          placeholder={t("allocations.searchByItemWarehouseOr")}
          onSearch={setSearch}
          value={search}
          delay={300}
          className="flex-1"
        />
        <select
          aria-label={t("allocations.sortAllocations")}
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as "newest" | "fefo")}
          className="input w-full sm:w-52"
        >
          <option value="newest">{t("allocations.sortNewestFirst")}</option>
          <option value="fefo">{t("allocations.sortFefoEarliestExpiry")}</option>
        </select>
      </div>

      <SavedViewsBar
        entity="allocations"
        currentView={{ filters: { search, sortBy } }}
        onApplyView={(v) => {
          const f = v.filters ?? {};
          setSearch(typeof f.search === "string" ? f.search : "");
          setSortBy(f.sortBy === "fefo" ? "fefo" : "newest");
        }}
      />

      {isLoading && allocations.length === 0 ? (
        <SkeletonTable rows={5} cols={5} />
      ) : allocations.length === 0 ? (
        <EmptyState
          icon={<Plus size={28} />}
          title={t("allocations.noAllocationsYet")}
          description={t("pageText.allocationsEmpty")}
          action={<button onClick={() => setCreateOpen(true)} className="btn btn-primary">{t("allocations.newAllocation")}</button>}
        />
      ) : (
      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr style={{ borderBottom: "1px solid var(--border)", background: "var(--surface-hover)" }}>
              {bulkSelectMode && (
                <th scope="col" className="px-5 py-3.5">
                  <input type="checkbox" aria-label={t("allocations.selectAllAllocationsOnThis")}
                    checked={selectedAllocations.size === paginatedData.items.length && paginatedData.items.length > 0}
                    onChange={toggleSelectAll}
                    className="rounded border-[var(--border)] text-[var(--status-success-text)] focus:ring-[var(--border-focus)]" />
                </th>
              )}
              <th scope="col" className="text-left px-5 py-3.5 text-[12px] font-semibold " style={{ color: "var(--text-muted)" }}>{t("customFieldsPage.item")}</th>
              <th scope="col" className="text-left px-5 py-3.5 text-[12px] font-semibold " style={{ color: "var(--text-muted)" }}>{t("allocationDetail.warehouse")}</th>
              <th scope="col" className="text-left px-5 py-3.5 text-[12px] font-semibold " style={{ color: "var(--text-muted)" }}>{t("itemDetail.quantity")}</th>
              <th scope="col" className="text-left px-5 py-3.5 text-[12px] font-semibold " style={{ color: "var(--text-muted)" }}>{t("allocationDetail.allocatedBy")}</th>
              <th scope="col" className="text-left px-5 py-3.5 text-[12px] font-semibold " style={{ color: "var(--text-muted)" }}>{t("itemDetail.date")}</th>
              <th scope="col" className="px-5 py-3.5"><span className="sr-only">{t("common.actions")}</span></th>
            </tr>
          </thead>
          <tbody>
            {paginatedData.items.length === 0 && (
              <tr><td colSpan={bulkSelectMode ? 7 : 6} className="text-center py-10" style={{ color: "var(--text-muted)" }}>{t("allocations.noAllocationsMatchYourSearch")}</td></tr>
            )}
            {paginatedData.items.map((a) => (
              <tr key={a._id} className="table-row" style={{ borderBottom: "1px solid var(--border-light)" }}>
                {bulkSelectMode && (
                  <td className="px-5 py-4">
                    <input type="checkbox" aria-label={`Select allocation of ${a.itemName ?? "unknown item"}`} checked={selectedAllocations.has(a._id)} onChange={() => toggleSelection(a._id)}
                      className="rounded border-[var(--border)] text-[var(--status-success-text)] focus:ring-[var(--border-focus)]" />
                  </td>
                )}
                <td className="px-5 py-4 font-medium" style={{ color: "var(--text-primary)" }}>
                  <button onClick={() => navigate(`/allocations/${a._id}`)} className="text-[var(--status-success-text)] hover:underline">{a.itemName ?? a.itemId ?? "Unknown item"}</button>
                  {(a.batchNumber || a.expiresAt || a.binId) && (
                    <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                      {a.binId && allBins?.find((b) => b._id === a.binId) && (
                        <span className="px-1.5 py-0.5 rounded bg-[var(--accent-subtle)] font-mono text-[10px] text-[var(--accent-text)]">
                          {t("allocations.bin")} {allBins.find((b) => b._id === a.binId)?.code}
                        </span>
                      )}
                      {a.batchNumber && (
                        <span className="px-1.5 py-0.5 rounded bg-[var(--surface-subtle)] border border-[var(--border)] font-mono text-[10px] text-[var(--text-secondary)]">
                          {a.batchNumber}
                        </span>
                      )}
                      {a.expiresAt && (
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
 a.expiresAt < now
                            ? "bg-[var(--status-danger-bg)] text-[var(--status-danger-text)]  "
                            : a.expiresAt < now + 14 * 86400000
                              ? "bg-[var(--status-warning-bg)] text-[var(--status-warning-text)]  "
                              : "bg-[var(--status-info-bg)] text-[var(--status-info-text)]  "
                        }`}>
                          {t("allocations.exp")} {new Date(a.expiresAt).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                  )}
                </td>
                <td className="px-5 py-4" style={{ color: "var(--text-secondary)" }}>{a.warehouseName ?? a.warehouseId ?? "Unknown warehouse"}</td>
                <td className="px-5 py-4 font-mono font-semibold tabular-nums" style={{ color: "var(--text-primary)" }}>
                  {(a.allocatedQuantity ?? 0).toLocaleString()} <span className="text-xs font-normal text-[var(--text-muted)]">units</span>
                </td>
                <td className="px-5 py-4" style={{ color: "var(--text-muted)" }}>{a.createdByName ?? a.createdBy}</td>
                <td className="px-5 py-4 font-mono text-xs tabular-nums" style={{ color: "var(--text-muted)" }}>{new Date(a.createdAt).toLocaleDateString()}</td>
                <td className="px-5 py-4">
                  <div className="flex items-center gap-2 justify-end">
                    <button
                      onClick={() => navigate(`/allocations/${a._id}`)}
                      className="btn btn-secondary text-xs py-1 px-2.5"
                      aria-label={`View details for ${a.itemName ?? "allocation"}`}
                    >
                      <Eye size={13} aria-hidden="true" />
                      {t("allocations.view")}
                    </button>
                    <button
                      onClick={() => setDeallocateTarget(a)}
                      aria-label={`Deallocate ${a.itemName ?? "allocation"}`}
                      className="btn text-xs py-1 px-2.5 border"
                      style={{
                        background: "var(--status-danger-bg)",
                        color: "var(--status-danger-text)",
                        borderColor: "var(--status-danger-border)",
                      }}
                    >
                      {t("allocations.deallocate")}
                    </button>
                  </div>
                </td>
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

      </>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title={`New ${domain.terms.allocation}`}>
        <NewAllocationForm onClose={() => setCreateOpen(false)} />
      </Modal>

      <Modal
        open={transferOpen}
        onClose={() => {
          setTransferOpen(false);
          if (searchParams.get("transferFrom")) setSearchParams({});
        }}
        title={t("allocations.transferStockBetweenWarehouses")}
      >
        <TransferForm
          initialFromName={searchParams.get("transferFrom") ?? undefined}
          initialToName={searchParams.get("transferTo") ?? undefined}
          initialQty={searchParams.get("transferQty") ?? undefined}
          onClose={() => {
            setTransferOpen(false);
            if (searchParams.get("transferFrom")) setSearchParams({});
            setTab("transfers");
          }}
        />
      </Modal>

      <ConfirmDialog
        open={!!deallocateTarget}
        onClose={() => setDeallocateTarget(null)}
        onConfirm={handleDeallocate}
        title={t("allocations.deallocate")}
        confirmLabel={t("ui.deallocate")}
        message={`Remove allocation of ${deallocateTarget?.allocatedQuantity} units of "${deallocateTarget?.itemName ?? "unknown item"}" from "${deallocateTarget?.warehouseName ?? "unknown warehouse"}"? Resources will be restored.`}
      />
    </div>
  );
}
