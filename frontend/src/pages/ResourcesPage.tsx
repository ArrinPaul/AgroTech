import { useTranslation } from "react-i18next";
import { useState, useMemo, useId } from "react";
import { Plus, Pencil, Trash2, SlidersHorizontal, FlaskConical, AlertTriangle, Download, Upload, CheckSquare, Check, Truck, ShoppingCart, QrCode, Printer } from "lucide-react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { getFriendlyErrorMessage } from "../utils/errors";
import { useData } from "../contexts/DataContext";
import { useOrganization } from "../contexts/OrganizationContext";
import { useToast } from "../components/Toast";
import { usePagination } from "../hooks/usePagination";
import { usePermissions } from "../hooks/usePermissions";
import { validateStringLength, validateNumberRange } from "../utils/security";
import Modal from "../components/Modal";
import CsvImportModal from "../components/CsvImportModal";
import BarcodeScannerModal from "../components/BarcodeScannerModal";
import { exportBarcodeLabels } from "../utils/labelExport";
import { exportToExcel } from "../utils/exportUtils";
import { usePageShortcut } from "../hooks/useAccessibility";
import { useDeferredDelete } from "../hooks/useDeferredDelete";
import ConfirmDialog from "../components/ConfirmDialog";
import { SavedViewsBar } from "../components/SavedViewsBar";
import SearchBar from "../components/SearchBar";
import Pagination from "../components/Pagination";
import EmptyState from "../components/EmptyState";
import { SkeletonTable } from "../components/Skeleton";
import { PageHeader, Button, ActionMenu, ActionMenuItem } from "../components/ui";
import { getDomainConfig, getResourceTypeLabel } from "../config/domain";
import { CustomFieldsInput } from "../components/CustomFieldsInput";
import { formatCustomFieldValue, useCustomFieldsForEntity } from "../hooks/useCustomFields";
import type { CustomFieldValue } from "../types";
import type { Resource, ResourceType, IndustryProfile } from "../types";

const TYPE_COLORS: Record<ResourceType, string> = {
  FERTILIZER: "bg-[var(--status-success-bg)] text-[var(--status-success-text)]  ",
  PESTICIDE: "bg-[var(--status-warning-bg)] text-[var(--status-warning-text)]  ",
  RAW_MATERIAL: "bg-[var(--status-warning-bg)] text-[var(--status-warning-text)]  ",
  COMPONENT: "bg-[var(--status-info-bg)] text-[var(--status-info-text)]  ",
  PACKAGING: "bg-[var(--status-info-bg)] text-[var(--status-info-text)]  ",
  CONSUMABLE: "bg-[var(--status-success-bg)] text-[var(--status-success-text)]  ",
  EQUIPMENT: "bg-[var(--surface-subtle)] text-[var(--text-secondary)]  ",
  REAGENT: "bg-[var(--status-info-bg)] text-[var(--status-info-text)]  ",
  OTHER: "bg-[var(--surface-subtle)] text-[var(--text-secondary)]  ",
};

type FormData = {
  name: string;
  type: ResourceType;
  stockQuantity: string;
  barcode: string;
  unitCost: string;
  minStockThreshold: string;
  reorderQuantity: string;
  supplierId: string;
};

function ResourceForm({ initial, industry, suppliers, onSubmit, onClose }: {
  initial?: Partial<FormData>;
  industry?: IndustryProfile;
  suppliers?: { _id: string; name: string }[];
  onSubmit: (d: FormData) => Promise<void> | void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const domain = getDomainConfig(industry);
  const uid = useId();
  const [form, setForm] = useState<FormData>({
    name: initial?.name ?? "",
    type: initial?.type ?? domain.resourceTypes[0]?.value ?? "FERTILIZER",
    stockQuantity: initial?.stockQuantity ?? "",
    barcode: initial?.barcode ?? "",
    unitCost: initial?.unitCost ?? "",
    minStockThreshold: initial?.minStockThreshold ?? "",
    reorderQuantity: initial?.reorderQuantity ?? "",
    supplierId: initial?.supplierId ?? "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const set = (k: keyof FormData, v: string) => {
    setForm((p) => ({ ...p, [k]: v }));
    if (errors[k]) setErrors(prev => ({ ...prev, [k]: "" }));
  };

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};
    const nameValid = validateStringLength(form.name, 1, 100, "Resource name");
    if (!nameValid.valid) newErrors.name = nameValid.error!;
    const qty = Number(form.stockQuantity);
    const qtyValid = validateNumberRange(qty, 0, 1000000, "Stock quantity");
    if (!qtyValid.valid) newErrors.stockQuantity = qtyValid.error!;
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;
    setIsSubmitting(true);
    try { await onSubmit(form); } finally { setIsSubmitting(false); }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor={`${uid}-f1`} className="block text-[13px] font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>{t("resources.name")}</label>
        <input id={`${uid}-f1`} required value={form.name} onChange={(e) => set("name", e.target.value)}
          className={`input ${errors.name ? "input-error" : ""}`}
          placeholder={t("resources.eGNpkFertilizer")} />
        {errors.name && <p role="alert" className="mt-1 text-sm text-[var(--status-danger-text)]">{errors.name}</p>}
      </div>
      <div>
        <label htmlFor={`${uid}-f2`} className="block text-[13px] font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>{t("resources.type")}</label>
        <select id={`${uid}-f2`} value={form.type} onChange={(e) => set("type", e.target.value)}
          className="input">
          {domain.resourceTypes.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor={`${uid}-f3`} className="block text-[13px] font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>{t("resources.stockQuantity")}</label>
        <input id={`${uid}-f3`} required type="number" min={0} value={form.stockQuantity} onChange={(e) => set("stockQuantity", e.target.value)}
          className={`input ${errors.stockQuantity ? "input-error" : ""}`}
          placeholder={t("resources.eG100")} />
        {errors.stockQuantity && <p role="alert" className="mt-1 text-sm text-[var(--status-danger-text)]">{errors.stockQuantity}</p>}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor={`${uid}-f4`} className="block text-[13px] font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>{t("resources.minStockAlert")}</label>
          <input id={`${uid}-f4`} type="number" min={0} value={form.minStockThreshold} onChange={(e) => set("minStockThreshold", e.target.value)}
            className="input" placeholder={t("resources.default50")} />
        </div>
        <div>
          <label htmlFor={`${uid}-f5`} className="block text-[13px] font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>{t("resources.reorderQty")}</label>
          <input id={`${uid}-f5`} type="number" min={0} value={form.reorderQuantity} onChange={(e) => set("reorderQuantity", e.target.value)}
            className="input" placeholder={t("resources.eG200")} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor={`${uid}-bar`} className="block text-[13px] font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>{t("items.barcodeQr")}</label>
          <input id={`${uid}-bar`} value={form.barcode} onChange={(e) => set("barcode", e.target.value)} className="input font-mono" placeholder={t("items.scanOrEnterCode")} />
        </div>
        <div>
          <label htmlFor={`${uid}-cost`} className="block text-[13px] font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>{t("items.unitCost")}</label>
          <input id={`${uid}-cost`} type="number" min={0} step="0.01" value={form.unitCost} onChange={(e) => set("unitCost", e.target.value)} className="input" placeholder="0.00" />
        </div>
      </div>
      {suppliers && suppliers.length > 0 && (
        <div>
          <label htmlFor={`${uid}-sup`} className="block text-[13px] font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>{t("resources.supplierOptional")}</label>
          <select id={`${uid}-sup`} value={form.supplierId} onChange={(e) => set("supplierId", e.target.value)} className="input">
            <option value="">{t("resources.noSupplier")}</option>
            {suppliers.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
          </select>
        </div>
      )}
      <div className="flex justify-end gap-3 pt-2">
        <button type="button" onClick={onClose} className="btn btn-secondary">{t("common.cancel")}</button>
        <button type="submit" disabled={isSubmitting} className="btn btn-primary disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2">
          {isSubmitting && <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>}
          Save
        </button>
      </div>
    </form>
  );
}

function AdjustStockModal({ resource, onAdjust, onClose }: {
  resource: Resource;
  onAdjust: (delta: number) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const uid = useId();
  const [delta, setDelta] = useState("0");
  const numDelta = Number(delta) || 0;
  const preview = resource.stockQuantity + numDelta;

  return (
    <div className="space-y-4">
      <p className="text-sm" style={{ color: "var(--text-secondary)" }}>{t("resources.currentStock")} <strong style={{ color: "var(--text-primary)" }}>{resource.stockQuantity}</strong> units</p>
      <div>
        <label htmlFor={`${uid}-f4`} className="block text-[13px] font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>{t("resources.adjustmentAddDeduct")}</label>
        <input id={`${uid}-f4`} type="number" value={delta} onChange={(e) => setDelta(e.target.value)}
          className="input" />
      </div>
      <p className={`text-sm ${preview < 0 ? "text-[var(--status-danger-text)]" : ""}`} style={preview >= 0 ? { color: "var(--text-secondary)" } : undefined}>
        {t("resources.result")} <strong>{preview}</strong> units {preview < 0 && "(invalid)"}
      </p>
      <div className="flex justify-end gap-3">
        <button type="button" onClick={onClose} className="btn btn-secondary">{t("common.cancel")}</button>
        <button
          type="button"
          disabled={preview < 0 || numDelta === 0}
          onClick={() => { onAdjust(numDelta); onClose(); }}
          className="btn btn-primary disabled:opacity-40">
          {t("resources.apply")}
        </button>
      </div>
    </div>
  );
}

function SuppliersModal({
  organizationId,
  canManage,
  onClose,
}: {
  organizationId: Id<"organizations">;
  canManage: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { addToast } = useToast();
  const suppliers = useQuery(api.suppliers.listSuppliers, { organizationId });
  const createSupplier = useMutation(api.suppliers.createSupplier);
  const deleteSupplier = useMutation(api.suppliers.deleteSupplier);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [leadTime, setLeadTime] = useState("");
  const [supplierCustomFields, setSupplierCustomFields] = useState<Record<string, CustomFieldValue>>({});
  const supplierFieldDefs = useCustomFieldsForEntity("supplier");
  const [saving, setSaving] = useState(false);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await createSupplier({
        organizationId,
        name: name.trim(),
        contactEmail: email.trim() || undefined,
        leadTimeDays: leadTime.trim() ? Number(leadTime) : undefined,
        customFields: Object.keys(supplierCustomFields).length > 0 ? supplierCustomFields : undefined,
      });
      addToast(t("resources.supplierAdded"), "success");
      setName("");
      setEmail("");
      setLeadTime("");
      setSupplierCustomFields({});
    } catch (err) {
      addToast(getFriendlyErrorMessage(err), "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      {canManage && (
        <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input required value={name} onChange={(e) => setName(e.target.value)} className="input" placeholder={t("resources.supplierName")} />
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input" placeholder={t("resources.contactEmail")} />
          <div className="flex gap-2">
            <input type="number" min={0} value={leadTime} onChange={(e) => setLeadTime(e.target.value)} className="input" placeholder={t("resources.leadDays")} />
            <Button type="submit" variant="primary" disabled={saving || !name.trim()}>{t("resources.add")}</Button>
          </div>
          <div className="sm:col-span-3">
            <CustomFieldsInput defs={supplierFieldDefs} values={supplierCustomFields} onChange={setSupplierCustomFields} />
          </div>
        </form>
      )}
      <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-md max-h-64 overflow-y-auto">
        {!suppliers ? (
          <p className="p-4 text-xs text-[var(--text-muted)]">{t("resources.loadingSuppliers")}</p>
        ) : suppliers.length === 0 ? (
          <p className="p-4 text-xs text-[var(--text-muted)]">{t("resources.noSuppliersYet")}</p>
        ) : (
          suppliers.map((s) => (
            <div key={s._id} className="px-3.5 py-2.5 flex items-center justify-between text-xs">
              <div>
                <span className="font-medium text-[var(--text-primary)]">{s.name}</span>
                {s.contactEmail && <span className="ml-2 text-[var(--text-secondary)]">· {s.contactEmail}</span>}
                {s.leadTimeDays !== undefined && <span className="ml-2 text-[var(--text-muted)]">({s.leadTimeDays}d lead)</span>}
                {supplierFieldDefs.filter((f) => f.showInList).map((f) => (
                  <span key={f._id} className="ml-2 text-[var(--text-muted)]">
                    {f.name}: {formatCustomFieldValue((s as { customFields?: Record<string, CustomFieldValue> }).customFields?.[f.key])}
                  </span>
                ))}
              </div>
              {canManage && (
                <button
                  type="button"
                  onClick={() => deleteSupplier({ id: s._id }).then(() => addToast(t("resources.supplierRemoved"), "info")).catch((e) => addToast(getFriendlyErrorMessage(e), "error"))}
                  className="text-[var(--status-danger-text)] hover:underline"
                >
                  {t("warehouses.remove")}
                </button>
              )}
            </div>
          ))
        )}
      </div>
      <div className="flex justify-end">
        <button type="button" onClick={onClose} className="btn btn-secondary">{t("common.close")}</button>
      </div>
    </div>
  );
}

function PurchaseOrdersModal({
  organizationId,
  resources,
  canManage,
  onClose,
}: {
  organizationId: Id<"organizations">;
  resources: Resource[];
  canManage: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { addToast } = useToast();
  const pos = useQuery(api.purchaseOrders.listPurchaseOrders, { organizationId });
  const suggestions = useQuery(api.purchaseOrders.getReorderSuggestions, { organizationId });
  const priceHistory = useQuery(api.purchaseOrders.getSupplierPriceHistory, { organizationId });
  const createPO = useMutation(api.purchaseOrders.createPurchaseOrder);
  const markOrdered = useMutation(api.purchaseOrders.markOrdered);
  const receivePO = useMutation(api.purchaseOrders.receivePurchaseOrder);
  const cancelPO = useMutation(api.purchaseOrders.cancelPurchaseOrder);
  const [resourceId, setResourceId] = useState("");
  const [qty, setQty] = useState("");
  const [poCustomFields, setPoCustomFields] = useState<Record<string, CustomFieldValue>>({});
  const poFieldDefs = useCustomFieldsForEntity("purchaseOrder");
  const [partialQty, setPartialQty] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!resourceId || Number(qty) <= 0) return;
    setSaving(true);
    try {
      await createPO({ organizationId, resourceId: resourceId as Id<"resources">, quantity: Number(qty),
        customFields: Object.keys(poCustomFields).length > 0 ? poCustomFields : undefined,
      });
      addToast(t("resources.purchaseOrderCreated"), "success");
      setResourceId("");
      setQty("");
      setPoCustomFields({});
    } catch (err) {
      addToast(getFriendlyErrorMessage(err), "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      {suggestions && suggestions.length > 0 && (
        <div className="p-3 rounded-md border border-[var(--status-warning-border)] bg-[var(--status-warning-bg)]  space-y-2">
          <p className="text-xs font-semibold text-[var(--status-warning-text)] ">
            {t("resources.reorderSuggestions")} ({suggestions.length})
          </p>
          <div className="space-y-1.5">
            {suggestions.map((s) => (
              <div key={s.resourceId} className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[var(--text-primary)]">
                  <strong>{s.resourceName}</strong> — stock {s.currentStock} / min {s.minStockThreshold} · suggest {s.suggestedQuantity}
                  {s.supplierName ? ` (${s.supplierName})` : ""}
                </span>
                {canManage && (
                  <button
                    type="button"
                    onClick={() =>
                      createPO({
                        organizationId,
                        resourceId: s.resourceId,
                        supplierId: s.supplierId,
                        quantity: s.suggestedQuantity,
                      })
                        .then(() => addToast(t("resources.draftPoCreated", { name: s.resourceName }), "success"))
                        .catch((e) => addToast(getFriendlyErrorMessage(e), "error"))
                    }
                    className="btn btn-secondary text-xs py-0.5 px-2"
                  >
                    {t("resources.createPo")}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
      {canManage && (
        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <select required value={resourceId} onChange={(e) => setResourceId(e.target.value)} className="input sm:col-span-2">
            <option value="">{t("resources.selectResourceToOrder")}</option>
            {resources.map((r) => (
              <option key={r._id} value={r._id}>{r.name} (stock: {r.stockQuantity})</option>
            ))}
          </select>
          <div className="flex gap-2">
            <input required type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} className="input" placeholder={t("salesOrders.qty")} />
            <Button type="submit" variant="primary" disabled={saving || !resourceId}>{t("resources.order")}</Button>
          </div>
          <div className="sm:col-span-3">
            <CustomFieldsInput defs={poFieldDefs} values={poCustomFields} onChange={setPoCustomFields} />
          </div>
        </form>
      )}
      <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-md max-h-64 overflow-y-auto">
        {!pos ? (
          <p className="p-4 text-xs text-[var(--text-muted)]">{t("resources.loadingPurchaseOrders")}</p>
        ) : pos.length === 0 ? (
          <p className="p-4 text-xs text-[var(--text-muted)]">{t("resources.noPurchaseOrdersYet")}</p>
        ) : (
          pos.map((po) => {
            const received = po.receivedQuantity ?? (po.status === "RECEIVED" ? po.quantity : 0);
            const remaining = Math.max(0, po.quantity - received);
            const canReceive = po.status === "DRAFT" || po.status === "ORDERED" || po.status === "PARTIALLY_RECEIVED";
            const inputQty = partialQty[po._id] ?? String(remaining);
            return (
              <div key={po._id} className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <p className="font-medium text-[var(--text-primary)]">
                    {po.resourceName} — <span className="font-mono">{received}/{po.quantity}</span> {po.resourceUnit ?? "units"}
                  </p>
                  <p className="text-[var(--text-muted)]">
                    {t("resources.status")} <span className="font-semibold">{po.status}</span>
                    {po.supplierName ? ` · ${po.supplierName}` : ""}
                  </p>
                  {poFieldDefs.filter((f) => f.showInList).map((f) => (
                    <p key={f._id} className="text-[11px] text-[var(--text-muted)]">
                      {f.name}: {formatCustomFieldValue((po as { customFields?: Record<string, CustomFieldValue> }).customFields?.[f.key])}
                    </p>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  {canManage && po.status === "DRAFT" && (
                    <button type="button" onClick={() => markOrdered({ id: po._id }).then(() => addToast(t("resources.markedOrdered"), "info")).catch((e) => addToast(getFriendlyErrorMessage(e), "error"))} className="btn btn-secondary text-xs py-1 px-2">
                      {t("resources.markOrdered")}
                    </button>
                  )}
                  {canReceive && (
                    <>
                      <input
                        type="number"
                        min={1}
                        max={remaining}
                        value={inputQty}
                        onChange={(e) => setPartialQty((p) => ({ ...p, [po._id]: e.target.value }))}
                        className="input w-16 py-1 text-xs font-mono"
                        aria-label={`Receive quantity for ${po.resourceName}`}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          receivePO({ id: po._id, quantity: Number(inputQty) || remaining })
                            .then(() => addToast(t("resources.stockReceived"), "success"))
                            .catch((e) => addToast(getFriendlyErrorMessage(e), "error"))
                        }
                        className="btn btn-primary text-xs py-1 px-2"
                      >
                        {t("allocations.receive")}
                      </button>
                    </>
                  )}
                  {canManage && canReceive && (
                    <button type="button" onClick={() => cancelPO({ id: po._id }).then(() => addToast(t("resources.poCancelled"), "info")).catch((e) => addToast(getFriendlyErrorMessage(e), "error"))} className="text-[var(--status-danger-text)] hover:underline px-1">
                      {t("common.cancel")}
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
      {priceHistory && priceHistory.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-[var(--text-muted)]">
            {t("resources.recentSupplierPriceHistory")}
          </p>
          <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-md max-h-36 overflow-y-auto">
            {priceHistory.slice(0, 10).map((h) => (
              <div key={h._id} className="px-3 py-1.5 flex items-center justify-between text-xs">
                <span className="text-[var(--text-primary)]">{h.resourceName} · {h.supplierName}</span>
                <span className="font-mono text-[var(--text-secondary)]">
                  ${h.unitCost.toFixed(2)} × {h.quantity} ({new Date(h.recordedAt).toLocaleDateString()})
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="flex justify-end">
        <button type="button" onClick={onClose} className="btn btn-secondary">{t("common.close")}</button>
      </div>
    </div>
  );
}

export default function ResourcesPage() {
  const { t } = useTranslation();
  const { resources: allResources, createResource, updateResource, deleteResource, adjustStock, isLoading } = useData();
  const { hidden, deleteWithUndo } = useDeferredDelete();
  const resources = useMemo(() => allResources.filter((r) => !hidden.has(r._id)), [allResources, hidden]);
  const { currentOrgId, selectedOrganization } = useOrganization();
  const bulkImportResources = useMutation(api.imports.bulkImportResources);
  const suppliers = useQuery(api.suppliers.listSuppliers, currentOrgId ? { organizationId: currentOrgId } : "skip");
  const domain = getDomainConfig(selectedOrganization?.industry, selectedOrganization?.customDomainConfig);
  const { canManage } = usePermissions();
  const { addToast } = useToast();
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<ResourceType | "ALL">("ALL");
  const [createOpen, setCreateOpen] = useState(false);
  usePageShortcut("n", () => setCreateOpen(true), canManage);
  const [importOpen, setImportOpen] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [suppliersOpen, setSuppliersOpen] = useState(false);
  const [posOpen, setPosOpen] = useState(false);
  const createPO = useMutation(api.purchaseOrders.createPurchaseOrder);
  const [editTarget, setEditTarget] = useState<Resource | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Resource | null>(null);
  const [adjustTarget, setAdjustTarget] = useState<Resource | null>(null);
  const [bulkSelectMode, setBulkSelectMode] = useState(false);
  const [selectedResources, setSelectedResources] = useState<Set<string>>(new Set());
  const [optimisticUpdates, setOptimisticUpdates] = useState<Map<string, Partial<Resource>>>(new Map());

  // Memoized filtered data
  const filtered = useMemo(() => {
    return resources.filter((r) => {
      const q = search.toLowerCase();
      const matchSearch = !search || (r.name ?? "").toLowerCase().includes(q) || (r.barcode ?? "").toLowerCase().includes(q);
      const matchType = typeFilter === "ALL" || r.type === typeFilter;
      return matchSearch && matchType;
    });
  }, [resources, search, typeFilter]);

  // Pagination
  const {
    paginatedData,
    currentPage,
    itemsPerPage,
    setPage,
    setItemsPerPage,
  } = usePagination(filtered, { initialPage: 1, itemsPerPage: 10 });

  async function handleCreate(form: FormData) {
    const qty = Number(form.stockQuantity);
    if (qty < 0) { addToast(t("resources.stockCannotBeNegative"), "error"); return; }
    const barcode = form.barcode.trim() || undefined;
    const unitCost = form.unitCost.trim() ? Number(form.unitCost) : undefined;
    const minStockThreshold = form.minStockThreshold.trim() ? Number(form.minStockThreshold) : undefined;
    const reorderQuantity = form.reorderQuantity.trim() ? Number(form.reorderQuantity) : undefined;
    const err = await createResource({
      name: form.name.trim(),
      type: form.type,
      stockQuantity: qty,
      barcode,
      unitCost,
      minStockThreshold,
      reorderQuantity,
      supplierId: form.supplierId || undefined,
    });
    if (err) { addToast(err, "error"); return; }
    addToast(t("resources.resourceCreated"), "success");
    setCreateOpen(false);
  }

  async function handleEdit(form: FormData) {
    if (!editTarget) return;
    const id = editTarget._id;
    const barcode = form.barcode.trim() || undefined;
    const unitCost = form.unitCost.trim() ? Number(form.unitCost) : undefined;
    const minStockThreshold = form.minStockThreshold.trim() ? Number(form.minStockThreshold) : undefined;
    const reorderQuantity = form.reorderQuantity.trim() ? Number(form.reorderQuantity) : undefined;
    const changes = {
      name: form.name.trim(),
      type: form.type,
      stockQuantity: Number(form.stockQuantity),
      barcode,
      unitCost,
      minStockThreshold,
      reorderQuantity,
      supplierId: form.supplierId || undefined,
    };
    setOptimisticUpdates(prev => new Map(prev).set(id, changes));
    const err = await updateResource(id, changes);
    setOptimisticUpdates(prev => { const m = new Map(prev); m.delete(id); return m; });
    if (err) { addToast(err, "error"); return; }
    addToast(t("resources.resourceUpdated"), "success");
    setEditTarget(null);
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    deleteWithUndo({ ids: [deleteTarget._id], message: t("resources.resourceDeleted"), run: deleteResource });
  }

  async function handleAdjust(delta: number) {
    if (!adjustTarget) return;
    const err = await adjustStock(adjustTarget._id, delta);
    if (err) { addToast(err, "error"); return; }
    addToast(delta >= 0 ? t("resources.stockAdded") : t("resources.stockDeducted"), "success");
  }

  // Bulk operations
  function toggleResourceSelection(id: string) {
    setSelectedResources(prev => {
      const s = new Set(prev);
      if (s.has(id)) s.delete(id); else s.add(id);
      return s;
    });
  }

  function toggleSelectAll() {
    if (selectedResources.size === paginatedData.items.length) {
      setSelectedResources(new Set());
    } else {
      setSelectedResources(new Set(paginatedData.items.map(r => r._id)));
    }
  }

  async function handleBulkDelete() {
    deleteWithUndo({ ids: [...selectedResources], message: t("resources.deletedCount", { count: selectedResources.size }), run: deleteResource });
    setSelectedResources(new Set());
    setBulkSelectMode(false);
  }

  // CSV Export
  function handleExport() {
    const headers = ["Name", "Type", "Stock quantity", "Status"];
    const rows = filtered.map(r => [
      r.name,
      r.type,
      r.stockQuantity.toString(),
      r.stockQuantity <= 0 ? "Out of stock" : r.stockQuantity < 50 ? "Low stock" : "In stock"
    ]);
    const csvContent = [headers, ...rows]
      .map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `resources_${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    addToast(t("resources.resourcesExportedToCsv"), "success");
  }

  function handleExportExcel() {
    const headers = ["Name", "Type", "Stock quantity", "Status"];
    const rows = filtered.map((r) => [
      r.name,
      r.type,
      r.stockQuantity,
      r.stockQuantity <= 0 ? "Out of stock" : r.stockQuantity < 50 ? "Low stock" : "In stock",
    ]);
    exportToExcel(headers, rows, `resources_${new Date().toISOString().split("T")[0]}`);
    addToast(t("common.exportedExcel", { what: domain.terms.resources }), "success");
  }

  const outOfStock = resources.filter((r) => (r.stockQuantity ?? 0) === 0).length;
  const lowStock = resources.filter((r) => r.stockQuantity > 0 && r.stockQuantity < 50).length;

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("nav.resources")}
        description={`${filtered.length} of ${resources.length} resources${bulkSelectMode && selectedResources.size > 0 ? ` — ${selectedResources.size} selected` : ""}`}
        actions={
          <>
            <ActionMenu label={t("common.more")}>
            <ActionMenuItem onClick={() => setScanOpen(true)}>
              <QrCode size={14} aria-hidden="true" />
              {t("items.scan")}
            </ActionMenuItem>
            <ActionMenuItem
              onClick={() =>
                exportBarcodeLabels(
                  filtered.map((r) => ({
                    title: r.name,
                    code: r.barcode || r._id,
                    subtitle: `${r.stockQuantity} ${r.unit ?? "units"} • ${r.type}`,
                  })),
                  "resource_labels.pdf"
                )
              }
            >
              <Printer size={14} aria-hidden="true" />
              {t("items.labels")}
            </ActionMenuItem>
            <ActionMenuItem onClick={() => setPosOpen(true)}>
              <ShoppingCart size={14} aria-hidden="true" />
              {t("resources.purchaseOrders")}
            </ActionMenuItem>
            <ActionMenuItem onClick={() => setSuppliersOpen(true)}>
              <Truck size={14} aria-hidden="true" />
              {t("resources.suppliers")}
            </ActionMenuItem>
            <ActionMenuItem onClick={handleExport}>
              <Download size={14} aria-hidden="true" />
              {t("auditLog.exportCsv")}
            </ActionMenuItem>
            <ActionMenuItem onClick={handleExportExcel}>
              <Download size={14} aria-hidden="true" />
              {t("allocations.exportExcel")}
            </ActionMenuItem>
            {canManage && (
              <ActionMenuItem onClick={() => setImportOpen(true)}>
                  <Upload size={14} aria-hidden="true" />
                  {t("warehouses.importCsv")}
                </ActionMenuItem>
            )}
            </ActionMenu>
            {canManage && (
              <>
                
                <Button
                  variant={bulkSelectMode ? "primary" : "secondary"}
                  onClick={() => { setBulkSelectMode(!bulkSelectMode); setSelectedResources(new Set()); }}
                >
                  <CheckSquare size={14} aria-hidden="true" />
                  {bulkSelectMode ? "Cancel selection" : "Bulk select"}
                </Button>
                <Button variant="primary" onClick={() => setCreateOpen(true)}>
                  <Plus size={14} aria-hidden="true" />
                  {t("resources.addResource")}
                </Button>
              </>
            )}
          </>
        }
      />

      {/* Warnings */}
      {(outOfStock > 0 || lowStock > 0) && (
        <div className="flex gap-3 flex-wrap">
          {outOfStock > 0 && (
            <div className="flex items-center gap-2 bg-[var(--status-danger-bg)] border border-[var(--status-danger-border)]  rounded-lg px-3 py-2 text-sm text-[var(--status-danger-text)] ">
              <AlertTriangle size={14} /> {outOfStock} {outOfStock === 1 ? "resource" : "resources"} out of stock
            </div>
          )}
          {lowStock > 0 && (
            <div className="flex items-center gap-2 bg-[var(--status-warning-bg)] border border-[var(--status-warning-border)]  rounded-lg px-3 py-2 text-sm text-[var(--status-warning-text)] ">
              <AlertTriangle size={14} /> {lowStock} {lowStock === 1 ? "resource" : "resources"} running low
            </div>
          )}
        </div>
      )}

      {/* Bulk Actions Bar */}
      {bulkSelectMode && selectedResources.size > 0 && (
        <div className="bg-[var(--status-info-bg)] border border-[var(--status-info-border)]  rounded-lg p-4">
          <div className="flex items-center justify-between">
            <span className="text-sm text-[var(--status-info-text)] ">
              {selectedResources.size} resources selected
            </span>
            <button onClick={handleBulkDelete}
              className="px-3 py-1 text-xs bg-[var(--status-danger-bg)] text-[var(--status-danger-text)]  rounded-md hover:bg-[var(--status-danger-bg)] ">
              {t("items.deleteAll")}
            </button>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex gap-3 flex-wrap">
        <SearchBar
          placeholder={t("resources.searchResourcesByName")}
          onSearch={setSearch}
          value={search}
          delay={300}
          className="flex-1 min-w-48"
        />
        <div className="flex gap-1 flex-wrap">
          <button type="button" aria-pressed={typeFilter === "ALL"} onClick={() => setTypeFilter("ALL")}
            className={`px-3 py-2 text-xs font-medium rounded-lg transition-colors ${
 typeFilter === "ALL"
                ? "bg-[var(--accent)] text-[var(--on-accent)]"
                : "border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
            }`}>
            {t("resources.all")}
          </button>
          {domain.resourceTypes.map((t) => (
            <button key={t.value} type="button" aria-pressed={typeFilter === t.value} onClick={() => setTypeFilter(t.value)}
              className={`px-3 py-2 text-xs font-medium rounded-lg transition-colors ${
 typeFilter === t.value
                  ? "bg-[var(--accent)] text-[var(--on-accent)]"
                  : "border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
              }`}>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <SavedViewsBar
        entity="resources"
        currentView={{ filters: { search, typeFilter } }}
        onApplyView={(v) => {
          const f = v.filters ?? {};
          setSearch(typeof f.search === "string" ? f.search : "");
          setTypeFilter(typeof f.typeFilter === "string" ? (f.typeFilter as ResourceType | "ALL") : "ALL");
        }}
      />

      {/* Table */}
      {isLoading && resources.length === 0 ? (
        <SkeletonTable rows={5} cols={4} />
      ) : resources.length === 0 ? (
        <EmptyState
          icon={<FlaskConical size={28} />}
          title={t("resources.noResourcesYet")}
          description={canManage ? "Add fertilizers and pesticides to track stock." : "Ask an Admin or Manager to add resources."}
          action={canManage ? <button onClick={() => setCreateOpen(true)} className="btn btn-primary"><Plus size={15} /> {t("resources.addResource")}</button> : undefined}
        />
      ) : (
      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr style={{ borderBottom: "1px solid var(--border)", background: "var(--surface-hover)" }}>
              {bulkSelectMode && (
                <th scope="col" className="px-5 py-3.5">
                  <input type="checkbox" aria-label={t("resources.selectAllResourcesOnThis")}
                    checked={selectedResources.size === paginatedData.items.length && paginatedData.items.length > 0}
                    onChange={toggleSelectAll}
                    className="rounded border-[var(--border)] text-[var(--status-success-text)] focus:ring-[var(--border-focus)]" />
                </th>
              )}
              <th scope="col" className="text-left px-5 py-3.5 text-[12px] font-semibold " style={{ color: "var(--text-muted)" }}>{t("allocationDetail.name")}</th>
              <th scope="col" className="text-left px-5 py-3.5 text-[12px] font-semibold " style={{ color: "var(--text-muted)" }}>{t("customFieldsPage.type")}</th>
              <th scope="col" className="text-left px-5 py-3.5 text-[12px] font-semibold " style={{ color: "var(--text-muted)" }}>{t("resources.stock")}</th>
              <th scope="col" className="text-left px-5 py-3.5 text-[12px] font-semibold " style={{ color: "var(--text-muted)" }}>{t("allocationDetail.status")}</th>
              <th scope="col" className="px-5 py-3.5"><span className="sr-only">{t("common.actions")}</span></th>
            </tr>
          </thead>
          <tbody>
            {paginatedData.items.length === 0 && (
              <tr><td colSpan={bulkSelectMode ? 6 : 5} className="text-center py-10" style={{ color: "var(--text-muted)" }}>{t("resources.noResourcesMatchYourFilters")}</td></tr>
            )}
            {paginatedData.items.map((r) => {
              const optimistic = optimisticUpdates.get(r._id);
              const displayName = optimistic?.name ?? r.name;
              const displayStock = optimistic?.stockQuantity ?? r.stockQuantity;
              const threshold = r.minStockThreshold ?? 50;
              const status = displayStock === 0 ? "OUT" : displayStock < threshold ? "LOW" : "OK";
              return (
                <tr key={r._id} className={`table-row ${optimistic ? "ring-1 ring-inset ring-[var(--status-success-border)] " : ""}`} style={{ borderBottom: "1px solid var(--border-light)" }}>
                  {bulkSelectMode && (
                    <td className="px-5 py-4">
                      <input type="checkbox" aria-label={`Select ${r.name}`} checked={selectedResources.has(r._id)} onChange={() => toggleResourceSelection(r._id)}
                        className="rounded border-[var(--border)] text-[var(--status-success-text)] focus:ring-[var(--border-focus)]" />
                    </td>
                  )}
                  <td className="px-5 py-4 font-medium" style={{ color: "var(--text-primary)" }}>
                    <div className="flex items-center gap-2">
                      <FlaskConical size={15} className="text-[var(--status-success-text)] flex-shrink-0" />
                      <span>{displayName}</span>
                      {optimistic && <Check size={12} className="text-[var(--status-success-text)]" />}
                    </div>
                    {r.supplierId && suppliers?.find((s) => s._id === r.supplierId) && (
                      <p className="text-[11px] font-normal text-[var(--text-muted)] pl-5 mt-0.5">
                        {t("resources.supplier")} {suppliers.find((s) => s._id === r.supplierId)?.name}
                      </p>
                    )}
                  </td>
                  <td className="px-5 py-4">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${TYPE_COLORS[r.type] ?? ""}`}>
                      {getResourceTypeLabel(r.type, selectedOrganization?.industry)}
                    </span>
                  </td>
                  <td className="px-5 py-4 font-mono font-semibold tabular-nums" style={{ color: "var(--text-primary)" }}>
                    {(displayStock ?? 0).toLocaleString()} <span className="text-xs font-normal text-[var(--text-muted)]">{r.unit ?? "units"}</span>
                  </td>
                  <td className="px-5 py-4">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${status === "OUT" ? "bg-[var(--status-danger-bg)] text-[var(--status-danger-text)]  " : status === "LOW" ? "bg-[var(--status-warning-bg)] text-[var(--status-warning-text)]  " : "bg-[var(--status-success-bg)] text-[var(--status-success-text)]  "}`}>
                      {status === "OUT" ? "Out of stock" : status === "LOW" ? "Low stock" : "In stock"}
                    </span>
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-1 justify-end">
                      {canManage && (status === "LOW" || status === "OUT") && currentOrgId && (
                        <button
                          onClick={async () => {
                            try {
                              await createPO({
                                organizationId: currentOrgId,
                                resourceId: r._id as Id<"resources">,
                                quantity: r.reorderQuantity && r.reorderQuantity > 0 ? r.reorderQuantity : 100,
                              });
                              addToast(t("resources.draftPoCreated", { name: r.name }), "success");
                              setPosOpen(true);
                            } catch (err) {
                              addToast(getFriendlyErrorMessage(err), "error");
                            }
                          }}
                          className="btn btn-secondary text-xs py-1 px-2"
                          title={t("resources.createPurchaseOrder")}
                        >
                          <ShoppingCart size={12} aria-hidden="true" />
                          {t("resources.reorder")}
                        </button>
                      )}
                      <button
                        onClick={() => setAdjustTarget(r)}
                        className="btn btn-secondary text-xs py-1 px-2.5"
                        title={t("resources.adjustStock")}
                        aria-label={`Adjust stock for ${r.name}`}
                      >
                        <SlidersHorizontal size={13} aria-hidden="true" />
                        {t("resources.adjust")}
                      </button>
                      {canManage && <button onClick={() => setEditTarget(r)} className="btn-ghost p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--status-info-text)] hover:bg-[var(--status-info-bg)] transition-all" aria-label={`Edit ${r.name}`}><Pencil size={15} aria-hidden="true" /></button>}
                      {canManage && <button onClick={() => setDeleteTarget(r)} className="btn-ghost p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--status-danger-text)] hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-all" aria-label={`Delete ${r.name}`}><Trash2 size={15} aria-hidden="true" /></button>}
                    </div>
                  </td>
                </tr>
              );
            })}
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

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title={`Add ${domain.terms.resource}`}>
        <ResourceForm industry={selectedOrganization?.industry} suppliers={suppliers} onSubmit={handleCreate} onClose={() => setCreateOpen(false)} />
      </Modal>

      <Modal open={!!editTarget} onClose={() => setEditTarget(null)} title={`Edit ${domain.terms.resource}`}>
        {editTarget && (
          <ResourceForm
            industry={selectedOrganization?.industry}
            suppliers={suppliers}
            initial={{
              name: editTarget.name,
              type: editTarget.type,
              stockQuantity: String(editTarget.stockQuantity),
              barcode: editTarget.barcode ?? "",
              unitCost: editTarget.unitCost !== undefined ? String(editTarget.unitCost) : "",
              minStockThreshold: editTarget.minStockThreshold !== undefined ? String(editTarget.minStockThreshold) : "",
              reorderQuantity: editTarget.reorderQuantity !== undefined ? String(editTarget.reorderQuantity) : "",
              supplierId: editTarget.supplierId ?? "",
            }}
            onSubmit={handleEdit}
            onClose={() => setEditTarget(null)}
          />
        )}
      </Modal>

      <Modal open={!!adjustTarget} onClose={() => setAdjustTarget(null)} title={`Adjust Stock — ${adjustTarget?.name}`}>
        {adjustTarget && (
          <AdjustStockModal resource={adjustTarget} onAdjust={handleAdjust} onClose={() => setAdjustTarget(null)} />
        )}
      </Modal>

      <CsvImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title={`Import ${domain.terms.resources} from CSV`}
        templateFilename="resources_template.csv"
        templateCsv={`name,type,stockQuantity,unit\nSample Supply,${domain.resourceTypes[0]?.value ?? "FERTILIZER"},100,kg`}
        expectedColumns={["name", "type", "stockQuantity", "unit (optional)"]}
        parseRow={(cells, headers) => {
          const idx = (k: string) => headers.indexOf(k);
          const name = (idx("name") >= 0 ? cells[idx("name")] : cells[0]) ?? "";
          const typeRaw = ((idx("type") >= 0 ? cells[idx("type")] : cells[1]) ?? "").toUpperCase();
          const qtyRaw = (idx("stockquantity") >= 0 ? cells[idx("stockquantity")] : cells[2]) ?? "";
          const unit = (idx("unit") >= 0 ? cells[idx("unit")] : cells[3]) || undefined;
          const stockQuantity = Number(qtyRaw);
          if (!name.trim()) return { error: "Missing name" };
          const validType = domain.resourceTypes.find((t) => t.value === typeRaw)?.value;
          if (!validType) return { error: `Invalid type "${typeRaw}"` };
          if (!Number.isFinite(stockQuantity) || stockQuantity < 0) return { error: "stockQuantity must be >= 0" };
          return { row: { name: name.trim(), type: validType, stockQuantity, unit } };
        }}
        onImport={async (rows) => {
          if (!currentOrgId) throw new Error("No organization selected");
          const res = await bulkImportResources({ organizationId: currentOrgId, rows });
          addToast(t("common.importedCount", { count: res.imported, what: domain.terms.resources.toLowerCase() }), "success");
          return res;
        }}
      />

      <Modal open={posOpen} onClose={() => setPosOpen(false)} title={t("resources.purchaseOrders")}>
        {currentOrgId && (
          <PurchaseOrdersModal organizationId={currentOrgId} resources={resources} canManage={canManage} onClose={() => setPosOpen(false)} />
        )}
      </Modal>

      <Modal open={suppliersOpen} onClose={() => setSuppliersOpen(false)} title={t("resources.suppliers")}>
        {currentOrgId && (
          <SuppliersModal organizationId={currentOrgId} canManage={canManage} onClose={() => setSuppliersOpen(false)} />
        )}
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title={t("resources.deleteResource")}
        message={`Delete "${deleteTarget?.name}"? You can undo this for a few seconds afterwards.`}
      />

      <BarcodeScannerModal
        open={scanOpen}
        onClose={() => setScanOpen(false)}
        onSelect={(res) => {
          if (res.kind === "resource") setAdjustTarget(res.resource as Resource);
        }}
      />
    </div>
  );
}
