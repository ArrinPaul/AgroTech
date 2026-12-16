import { useTranslation } from "react-i18next";
import { useState, useMemo, useId } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Pencil, Trash2, ChevronDown, Eye, Download, Upload, Check, CheckSquare, Sprout, Package, Warehouse, QrCode, Printer } from "lucide-react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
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
import ConfirmDialog from "../components/ConfirmDialog";
import SearchBar from "../components/SearchBar";
import Pagination from "../components/Pagination";
import EmptyState from "../components/EmptyState";
import { SkeletonTable } from "../components/Skeleton";
import { PageHeader, Button, KPI } from "../components/ui";
import { getDomainConfig, getStatusMeta } from "../config/domain";
import { CustomFieldsInput } from "../components/CustomFieldsInput";
import { formatCustomFieldValue } from "../hooks/useCustomFields";
import { SavedViewsBar } from "../components/SavedViewsBar";
import type { Item, ItemStatus, Resource, ItemResource, CustomFieldDef, CustomFieldValue } from "../types";

const STATUS_STYLE: Record<ItemStatus, { bg: string; text: string; border: string }> = {
  PLANTED: { bg: "var(--accent-subtle)", text: "var(--accent-text)", border: "var(--border)" },
  GROWING: { bg: "var(--status-info-bg)", text: "var(--status-info-text)", border: "var(--status-info-border)" },
  HARVESTED: { bg: "var(--status-warning-bg)", text: "var(--status-warning-text)", border: "var(--status-warning-border)" },
  STORED: { bg: "var(--status-success-bg)", text: "var(--status-success-text)", border: "var(--status-success-border)" },
  INBOUND: { bg: "var(--accent-subtle)", text: "var(--accent-text)", border: "var(--border)" },
  IN_PROGRESS: { bg: "var(--status-info-bg)", text: "var(--status-info-text)", border: "var(--status-info-border)" },
  READY: { bg: "var(--status-warning-bg)", text: "var(--status-warning-text)", border: "var(--status-warning-border)" },
  DISPATCHED: { bg: "var(--status-info-bg)", text: "var(--status-info-text)", border: "var(--status-info-border)" },
  QA_HOLD: { bg: "var(--status-danger-bg)", text: "var(--status-danger-text)", border: "var(--status-danger-border)" },
};

type FormData = {
  name: string;
  quantity: string;
  sku: string;
  barcode: string;
  category: string;
  categoryId: string;
  parentItemId: string;
  variantSize: string;
  variantColour: string;
  unit: string;
  baseUnitId: string;
  purchaseUnitId: string;
  salesUnitId: string;
  unitCost: string;
  customFields?: Record<string, CustomFieldValue>;
};

interface CategoryOption {
  _id: string;
  name: string;
  parentId?: string;
}

interface UnitOption {
  _id: string;
  name: string;
  symbol: string;
  baseUnitSymbol: string;
  conversionFactor: number;
}

function ItemForm({ initial, itemLabel, customFieldDefs, categories, units, parentItems, editingItemId, onSubmit, onClose }: {
  initial?: Partial<FormData>;
  itemLabel?: string;
  customFieldDefs?: CustomFieldDef[];
  categories?: CategoryOption[];
  units?: UnitOption[];
  parentItems?: Array<{ _id: string; name: string; parentItemId?: string }>;
  editingItemId?: string;
  onSubmit: (d: FormData) => Promise<void> | void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const uid = useId();
  const [form, setForm] = useState<FormData>({
    name: initial?.name ?? "",
    quantity: initial?.quantity ?? "",
    sku: initial?.sku ?? "",
    barcode: initial?.barcode ?? "",
    category: initial?.category ?? "",
    categoryId: initial?.categoryId ?? "",
    parentItemId: initial?.parentItemId ?? "",
    variantSize: initial?.variantSize ?? "",
    variantColour: initial?.variantColour ?? "",
    unit: initial?.unit ?? "",
    baseUnitId: initial?.baseUnitId ?? "",
    purchaseUnitId: initial?.purchaseUnitId ?? "",
    salesUnitId: initial?.salesUnitId ?? "",
    unitCost: initial?.unitCost ?? "",
    customFields: initial?.customFields ?? {},
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const set = (k: keyof FormData, v: string) => {
    setForm((p) => ({ ...p, [k]: v }));
    // Clear error when user starts typing
    if (errors[k]) {
      setErrors(prev => ({ ...prev, [k]: "" }));
    }
  };

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};
    
    // Validate name
    const nameValid = validateStringLength(form.name, 1, 100, "Item name");
    if (!nameValid.valid) newErrors.name = nameValid.error!;
    
    // Validate quantity
    const qty = Number(form.quantity);
    const qtyValid = validateNumberRange(qty, 1, 1000000, "Quantity");
    if (!qtyValid.valid) newErrors.quantity = qtyValid.error!;
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;
    
    setIsSubmitting(true);
    try {
      await onSubmit(form);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor={`${uid}-f1`} className="block text-[13px] font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>{itemLabel ?? "Item"} Name *</label>
        <input id={`${uid}-f1`} required value={form.name} onChange={(e) => set("name", e.target.value)}
          className={`input ${errors.name ? "input-error" : ""}`}
          placeholder={t("items.eGHardRedWheat")} />
        {errors.name && <p role="alert" className="mt-1 text-sm text-rose-600 dark:text-rose-400">{errors.name}</p>}
      </div>
      <div className="grid grid-cols-3 gap-2">
        <div>
          <label htmlFor={`${uid}-sku`} className="block text-[13px] font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>SKU</label>
          <input id={`${uid}-sku`} value={form.sku} onChange={(e) => set("sku", e.target.value)} className="input" placeholder={t("items.sku001")} />
        </div>
        <div>
          <label htmlFor={`${uid}-cat`} className="block text-[13px] font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>{t("items.category")}</label>
          <input id={`${uid}-cat`} value={form.category} onChange={(e) => set("category", e.target.value)} className="input" placeholder={t("items.grainParts")} />
        </div>
        <div>
          <label htmlFor={`${uid}-unit`} className="block text-[13px] font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>{t("items.unit")}</label>
          <input id={`${uid}-unit`} value={form.unit} onChange={(e) => set("unit", e.target.value)} className="input" placeholder={t("items.kgPcs")} />
        </div>
      </div>

      {((categories && categories.length > 0) || (parentItems && parentItems.length > 0)) && (
        <div className="grid grid-cols-2 gap-2">
          {categories && categories.length > 0 && (
            <div>
              <label htmlFor={`${uid}-cat-id`} className="block text-[13px] font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>{t("items.categoryTree")}</label>
              <select
                id={`${uid}-cat-id`}
                value={form.categoryId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  const chosen = categories.find((c) => c._id === nextId);
                  setForm((p) => ({
                    ...p,
                    categoryId: nextId,
                    category: p.category || (chosen ? chosen.name : ""),
                  }));
                }}
                className="input"
              >
                <option value="">{t("lots.none")}</option>
                {categories.map((cat) => {
                  const parent = cat.parentId ? categories.find((c) => c._id === cat.parentId) : undefined;
                  return (
                    <option key={cat._id} value={cat._id}>
                      {parent ? `${parent.name} › ${cat.name}` : cat.name}
                    </option>
                  );
                })}
              </select>
            </div>
          )}
          {parentItems && parentItems.length > 0 && (
            <div>
              <label htmlFor={`${uid}-parent-item`} className="block text-[13px] font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>{t("items.variantOfParentItem")}</label>
              <select
                id={`${uid}-parent-item`}
                value={form.parentItemId}
                onChange={(e) => set("parentItemId", e.target.value)}
                disabled={!!editingItemId}
                className="input"
              >
                <option value="">{t("items.standaloneItem")}</option>
                {parentItems
                  .filter((it) => it._id !== editingItemId && !it.parentItemId)
                  .map((it) => (
                    <option key={it._id} value={it._id}>
                      {it.name}
                    </option>
                  ))}
              </select>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label htmlFor={`${uid}-var-size`} className="block text-[13px] font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>{t("items.variantSize")}</label>
          <input id={`${uid}-var-size`} value={form.variantSize} onChange={(e) => set("variantSize", e.target.value)} className="input" placeholder={t("items.eGL500g")} />
        </div>
        <div>
          <label htmlFor={`${uid}-var-colour`} className="block text-[13px] font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>{t("items.variantColourGrade")}</label>
          <input id={`${uid}-var-colour`} value={form.variantColour} onChange={(e) => set("variantColour", e.target.value)} className="input" placeholder={t("items.eGRedGradeA")} />
        </div>
      </div>

      {units && units.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label htmlFor={`${uid}-base-unit`} className="block text-[13px] font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>{t("items.baseUnit")}</label>
            <select
              id={`${uid}-base-unit`}
              value={form.baseUnitId}
              onChange={(e) => {
                const nextId = e.target.value;
                const chosen = units.find((u) => u._id === nextId);
                setForm((p) => ({
                  ...p,
                  baseUnitId: nextId,
                  unit: p.unit || (chosen ? chosen.symbol : ""),
                }));
              }}
              className="input"
            >
              <option value="">{t("lots.none")}</option>
              {units.map((u) => <option key={u._id} value={u._id}>{u.name} ({u.symbol})</option>)}
            </select>
          </div>
          <div>
            <label htmlFor={`${uid}-purchase-unit`} className="block text-[13px] font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>{t("items.purchaseUnit")}</label>
            <select id={`${uid}-purchase-unit`} value={form.purchaseUnitId} onChange={(e) => set("purchaseUnitId", e.target.value)} className="input">
              <option value="">{t("items.sameAsBase")}</option>
              {units.map((u) => <option key={u._id} value={u._id}>{u.name} ({u.symbol})</option>)}
            </select>
          </div>
          <div>
            <label htmlFor={`${uid}-sales-unit`} className="block text-[13px] font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>{t("items.salesUnit")}</label>
            <select id={`${uid}-sales-unit`} value={form.salesUnitId} onChange={(e) => set("salesUnitId", e.target.value)} className="input">
              <option value="">{t("items.sameAsBase")}</option>
              {units.map((u) => <option key={u._id} value={u._id}>{u.name} ({u.symbol})</option>)}
            </select>
          </div>
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label htmlFor={`${uid}-bar`} className="block text-[13px] font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>{t("items.barcodeQr")}</label>
          <input id={`${uid}-bar`} value={form.barcode} onChange={(e) => set("barcode", e.target.value)} className="input font-mono" placeholder={t("items.scanOrEnterCode")} />
        </div>
        <div>
          <label htmlFor={`${uid}-cost`} className="block text-[13px] font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>{t("items.unitCost")}</label>
          <input id={`${uid}-cost`} type="number" min={0} step="0.01" value={form.unitCost} onChange={(e) => set("unitCost", e.target.value)} className="input" placeholder="0.00" />
        </div>
      </div>
      <div>
        <label htmlFor={`${uid}-f2`} className="block text-[13px] font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>{t("items.quantityUnits")}</label>
        <input id={`${uid}-f2`} required type="number" min={1} value={form.quantity} onChange={(e) => set("quantity", e.target.value)}
          className={`input ${errors.quantity ? "input-error" : ""}`}
          placeholder={t("items.eG500")} />
        {errors.quantity && <p role="alert" className="mt-1 text-sm text-rose-600 dark:text-rose-400">{errors.quantity}</p>}
      </div>
      <CustomFieldsInput
        defs={customFieldDefs ?? []}
        values={form.customFields ?? {}}
        onChange={(next) => setForm((p) => ({ ...p, customFields: next }))}
        category={form.category.trim() || undefined}
      />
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

function ResourceLinkPanel({ item, resources, itemResources, onLink, onUnlink, canManage }: {
  item: Item;
  resources: Resource[];
  itemResources: ItemResource[];
  onLink: (resourceId: string, qty: number) => void;
  onUnlink: (resourceId: string) => void;
  canManage: boolean;
}) {
  const { t } = useTranslation();
  const linked = itemResources.filter((cr) => cr.itemId === item._id);
  const linkedIds = new Set(linked.map((cr) => cr.resourceId));
  const [selRes, setSelRes] = useState("");
  const [qty, setQty] = useState("1");

  return (
    <div className="space-y-4">
      <p className="text-sm" style={{ color: "var(--text-secondary)" }}>{t("items.manageResourceRequirementsFor")} <strong>{item.name}</strong>.</p>
      {linked.length === 0 ? (
        <p className="text-sm italic" style={{ color: "var(--text-muted)" }}>{t("items.noResourcesLinkedYet")}</p>
      ) : (
        <div className="space-y-2">
          {linked.map((cr) => {
            const res = resources.find((r) => r._id === cr.resourceId);
            return (
              <div key={cr._id} className="flex items-center justify-between rounded-lg px-3 py-2" style={{ background: "var(--surface-hover)" }}>
                <div>
                  <p className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>{res?.name ?? cr.resourceId}</p>
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>{cr.requiredQuantity} units / allocation unit</p>
                </div>
                {canManage && <button type="button" onClick={() => onUnlink(cr.resourceId)} aria-label={`Unlink ${res?.name ?? "resource"}`} className="text-xs text-rose-500 hover:text-rose-700">{t("items.unlink")}</button>}
              </div>
            );
          })}
        </div>
      )}
      {canManage && <div className="pt-3" style={{ borderTop: "1px solid var(--border-light)" }}>
        <p className="text-xs font-medium mb-2" style={{ color: "var(--text-secondary)" }}>{t("items.linkAResource")}</p>
        <div className="flex gap-2">
          <select aria-label={t("items.resourceToLink")} value={selRes} onChange={(e) => setSelRes(e.target.value)}
            className="input flex-1">
            <option value="">{t("items.selectResource")}</option>
            {resources.filter((r) => !linkedIds.has(r._id)).map((r) => (
              <option key={r._id} value={r._id}>{r.name} ({r.type})</option>
            ))}
          </select>
          <input type="number" min={0.01} step="any" value={qty} onChange={(e) => setQty(e.target.value)}
            className="input w-24"
            aria-label={t("items.requiredQuantityPerAllocatedUnit")}
            placeholder={t("items.qty")} />
          <button type="button" disabled={!selRes || !(Number(qty) > 0)} onClick={() => { onLink(selRes, Number(qty)); setSelRes(""); setQty("1"); }}
            className="btn btn-primary disabled:opacity-40">
            {t("items.link")}
          </button>
        </div>
        <p className="text-[11px] mt-1.5" style={{ color: "var(--text-muted)" }}>{t("items.quantityOfTheResourceConsumed")}</p>
      </div>}
    </div>
  );
}

export default function ItemsPage() {
  const { t } = useTranslation();
  const { items, resources, itemResources, allocations, createItem, updateItem, deleteItem, linkResource, unlinkResource, isLoading } = useData();
  const { currentOrgId, selectedOrganization } = useOrganization();
  const bulkImportItems = useMutation(api.imports.bulkImportItems);
  const customFieldDefs = useQuery(
    api.customFields.listCustomFields,
    currentOrgId ? { organizationId: currentOrgId, entityType: "item" } : "skip"
  ) as CustomFieldDef[] | undefined;
  const listCustomFields = useMemo(
    () => (customFieldDefs ?? []).filter((f) => f.showInList),
    [customFieldDefs]
  );
  const categories = useQuery(
    api.itemCategories.listCategories,
    currentOrgId ? { organizationId: currentOrgId } : "skip"
  );
  const units = useQuery(
    api.units.listUnits,
    currentOrgId ? { organizationId: currentOrgId } : "skip"
  );
  const domain = getDomainConfig(selectedOrganization?.industry, selectedOrganization?.customDomainConfig);
  const { canManage } = usePermissions();
  const navigate = useNavigate();
  const { addToast } = useToast();
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<ItemStatus | "ALL">("ALL");
  const [createOpen, setCreateOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Item | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Item | null>(null);
  const [resourcesTarget, setResourcesTarget] = useState<Item | null>(null);
  const [bulkSelectMode, setBulkSelectMode] = useState(false);
  const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set());
  const [optimisticUpdates, setOptimisticUpdates] = useState<Map<string, Partial<Item>>>(new Map());

  // Memoized filtered data
  const filtered = useMemo(() => {
    return items.filter((c) => {
      const q = searchQuery.toLowerCase();
      const matchSearch =
        !searchQuery ||
        (c.name ?? "").toLowerCase().includes(q) ||
        (c.sku ?? "").toLowerCase().includes(q) ||
        (c.barcode ?? "").toLowerCase().includes(q);
      const matchStatus = statusFilter === "ALL" || c.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [items, searchQuery, statusFilter]);

  // Pagination
  const {
    paginatedData,
    currentPage,
    itemsPerPage,
    setPage,
    setItemsPerPage,
  } = usePagination(filtered, { initialPage: 1, itemsPerPage: 10 });

  async function handleCreate(form: FormData) {
    const qty = Number(form.quantity);
    if (qty <= 0) { addToast(t("items.quantityMustBe0"), "error"); return; }
    const defaultStatus = domain.statuses[0]?.value ?? "PLANTED";
    const unitCost = form.unitCost.trim() ? Number(form.unitCost) : undefined;
    const variantAttributes: Record<string, string> = {};
    if (form.variantSize.trim()) variantAttributes.size = form.variantSize.trim();
    if (form.variantColour.trim()) variantAttributes.colour = form.variantColour.trim();
    const err = await createItem({
      name: form.name.trim(),
      quantity: qty,
      status: defaultStatus,
      sku: form.sku.trim() || undefined,
      barcode: form.barcode.trim() || undefined,
      category: form.category.trim() || undefined,
      categoryId: form.categoryId ? (form.categoryId as Id<"itemCategories">) : undefined,
      parentItemId: form.parentItemId ? (form.parentItemId as Id<"items">) : undefined,
      variantAttributes: Object.keys(variantAttributes).length > 0 ? variantAttributes : undefined,
      unit: form.unit.trim() || undefined,
      baseUnitId: form.baseUnitId ? (form.baseUnitId as Id<"unitDefinitions">) : undefined,
      purchaseUnitId: form.purchaseUnitId ? (form.purchaseUnitId as Id<"unitDefinitions">) : undefined,
      salesUnitId: form.salesUnitId ? (form.salesUnitId as Id<"unitDefinitions">) : undefined,
      unitCost,
      customFields: form.customFields && Object.keys(form.customFields).length > 0 ? form.customFields : undefined,
    });
    if (err) { addToast(err, "error"); return; }
    addToast(t("common.termCreated", { term: domain.terms.item }), "success");
    setCreateOpen(false);
  }

  async function handleEdit(form: FormData) {
    if (!editTarget) return;
    const qty = Number(form.quantity);
    if (qty <= 0) { addToast(t("items.quantityMustBe0"), "error"); return; }
    const unitCost = form.unitCost.trim() ? Number(form.unitCost) : undefined;
    const variantAttributes: Record<string, string> = {};
    if (form.variantSize.trim()) variantAttributes.size = form.variantSize.trim();
    if (form.variantColour.trim()) variantAttributes.colour = form.variantColour.trim();
    const err = await updateItem(editTarget._id, {
      name: form.name.trim(),
      quantity: qty,
      sku: form.sku.trim() || undefined,
      barcode: form.barcode.trim() || undefined,
      category: form.category.trim() || undefined,
      categoryId: form.categoryId ? (form.categoryId as Id<"itemCategories">) : undefined,
      variantAttributes: Object.keys(variantAttributes).length > 0 ? variantAttributes : undefined,
      unit: form.unit.trim() || undefined,
      baseUnitId: form.baseUnitId ? (form.baseUnitId as Id<"unitDefinitions">) : undefined,
      purchaseUnitId: form.purchaseUnitId ? (form.purchaseUnitId as Id<"unitDefinitions">) : undefined,
      salesUnitId: form.salesUnitId ? (form.salesUnitId as Id<"unitDefinitions">) : undefined,
      unitCost,
      customFields: form.customFields,
    });
    if (err) { addToast(err, "error"); return; }
    addToast(t("common.termUpdated", { term: domain.terms.item }), "success");
    setEditTarget(null);
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    const err = await deleteItem(deleteTarget._id);
    if (err) { addToast(err, "error"); return; }
    addToast(t("items.itemDeleted"), "success");
  }

  // Optimistic UI update for status changes (rolled back if the server rejects it)
  async function handleStatusChange(itemId: string, status: ItemStatus) {
    setOptimisticUpdates(prev => new Map(prev).set(itemId, { status }));
    const err = await updateItem(itemId, { status });
    if (err) addToast(err, "error");
    else addToast(t("items.statusUpdated"), "success");
    setTimeout(() => {
      setOptimisticUpdates(prev => {
        const newMap = new Map(prev);
        newMap.delete(itemId);
        return newMap;
      });
    }, err ? 0 : 800);
  }

  async function handleLink(itemId: string, resourceId: string, qty: number) {
    const err = await linkResource(itemId, resourceId, qty);
    addToast(err ?? "Resource linked", err ? "error" : "success");
  }

  async function handleUnlink(itemId: string, resourceId: string) {
    const err = await unlinkResource(itemId, resourceId);
    addToast(err ?? "Resource unlinked", err ? "error" : "info");
  }

  // Bulk operations
  function toggleItemSelection(itemId: string) {
    setSelectedItems(prev => {
      const newSet = new Set(prev);
      if (newSet.has(itemId)) {
        newSet.delete(itemId);
      } else {
        newSet.add(itemId);
      }
      return newSet;
    });
  }

  function toggleSelectAll() {
    if (selectedItems.size === paginatedData.items.length) {
      setSelectedItems(new Set());
    } else {
      setSelectedItems(new Set(paginatedData.items.map(c => c._id)));
    }
  }

  async function handleBulkStatusUpdate(status: ItemStatus) {
    const errors: string[] = [];
    for (const itemId of selectedItems) {
      const err = await updateItem(itemId, { status });
      if (err) errors.push(err);
    }
    const done = selectedItems.size - errors.length;
    if (errors.length > 0) addToast(t("items.updatedPartial", { done, total: selectedItems.size, error: errors[0] }), "error");
    else addToast(t("items.updatedStatus", { count: done, status }), "success");
    setSelectedItems(new Set());
    setBulkSelectMode(false);
  }

  async function handleBulkDelete() {
    const errors: string[] = [];
    for (const itemId of selectedItems) {
      const err = await deleteItem(itemId);
      if (err) errors.push(err);
    }
    
    const deleted = selectedItems.size - errors.length;
    if (errors.length > 0) {
      addToast(t("common.deletedPartial", { done: deleted, total: selectedItems.size, error: errors[0] }), "error");
    } else {
      addToast(t("items.deletedCount", { count: deleted }), "success");
    }
    
    setSelectedItems(new Set());
    setBulkSelectMode(false);
  }

  // CSV Export
  function handleExport() {
    const headers = ["Name", "Quantity", "Allocated", "Status", "Created", "Resources", ...listCustomFields.map((f) => f.name)];
    const rows = filtered.map(c => [
      c.name,
      c.quantity.toString(),
      allocations.filter(a => a.itemId === c._id).reduce((s, a) => s + a.allocatedQuantity, 0).toString(),
      c.status,
      new Date(c.createdAt).toLocaleDateString(),
      itemResources.filter(cr => cr.itemId === c._id).length.toString(),
      ...listCustomFields.map((f) => formatCustomFieldValue(c.customFields?.[f.key])),
    ]);
    
    const csvContent = [headers, ...rows]
      .map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    
    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `items_${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    addToast(t("items.itemsExportedToCsv"), "success");
  }

  function handleExportExcel() {
    const headers = ["Name", "Quantity", "Allocated", "Status", "Created", "Resources", ...listCustomFields.map((f) => f.name)];
    const rows = filtered.map((c) => [
      c.name,
      c.quantity,
      allocations.filter((a) => a.itemId === c._id).reduce((s, a) => s + a.allocatedQuantity, 0),
      c.status,
      new Date(c.createdAt).toLocaleDateString(),
      itemResources.filter((cr) => cr.itemId === c._id).length,
      ...listCustomFields.map((f) => formatCustomFieldValue(c.customFields?.[f.key])),
    ]);
    exportToExcel(headers, rows, `items_${new Date().toISOString().split("T")[0]}`);
    addToast(t("common.exportedExcel", { what: domain.terms.items }), "success");
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={domain.terms.items}
        description={`${filtered.length} of ${items.length} ${domain.terms.items.toLowerCase()}${bulkSelectMode && selectedItems.size > 0 ? ` — ${selectedItems.size} selected` : ""}`}
        actions={
          <>
            <Button variant="secondary" onClick={() => setScanOpen(true)}>
              <QrCode size={14} aria-hidden="true" />
              {t("items.scan")}
            </Button>
            <Button
              variant="secondary"
              onClick={() =>
                exportBarcodeLabels(
                  filtered.map((c) => {
                    const cfParts = listCustomFields
                      .map((f) => {
                        const v = c.customFields?.[f.key];
                        return v !== undefined ? `${f.name}: ${formatCustomFieldValue(v)}` : null;
                      })
                      .filter(Boolean);
                    return {
                      title: c.name,
                      code: c.barcode || c.sku || c._id,
                      subtitle: [
                        `${c.quantity} ${c.unit ?? "units"} • ${c.status}`,
                        ...cfParts,
                      ].join(" • "),
                    };
                  }),
                  "item_labels.pdf"
                )
              }
            >
              <Printer size={14} aria-hidden="true" />
              {t("items.labels")}
            </Button>
            <Button variant="secondary" onClick={handleExport}>
              <Download size={14} aria-hidden="true" />
              {t("auditLog.exportCsv")}
            </Button>
            <Button variant="secondary" onClick={handleExportExcel}>
              <Download size={14} aria-hidden="true" />
              {t("allocations.exportExcel")}
            </Button>
            {canManage && (
              <Button variant="secondary" onClick={() => setImportOpen(true)}>
                <Upload size={14} aria-hidden="true" />
                {t("warehouses.importCsv")}
              </Button>
            )}
            <Button
              variant={bulkSelectMode ? "primary" : "secondary"}
              onClick={() => { setBulkSelectMode(!bulkSelectMode); setSelectedItems(new Set()); }}
            >
              <CheckSquare size={14} aria-hidden="true" />
              {bulkSelectMode ? "Cancel selection" : "Bulk select"}
            </Button>
            {canManage && (
              <Button variant="primary" onClick={() => setCreateOpen(true)}>
                <Plus size={14} aria-hidden="true" />
                {t("items.addItem")}
              </Button>
            )}
          </>
        }
      />

      {/* Bulk Actions Bar */}
      {bulkSelectMode && selectedItems.size > 0 && (
        <div className="bg-blue-50 dark:bg-blue-900 border border-blue-200 dark:border-blue-700 rounded-lg p-4">
          <div className="flex items-center justify-between">
            <span className="text-sm text-blue-700 dark:text-blue-300">
              {selectedItems.size} items selected
            </span>
            <div className="flex gap-2 flex-wrap">
              {domain.statuses.map(s => (
                <button
                  key={s.value}
                  onClick={() => handleBulkStatusUpdate(s.value)}
                  className="px-3 py-1 text-xs bg-blue-100 dark:bg-blue-800 text-blue-700 dark:text-blue-300 rounded-md hover:bg-blue-200 dark:hover:bg-blue-700"
                >
                  {t("items.set")} {s.label}
                </button>
              ))}
              {canManage && (
                <button
                  onClick={handleBulkDelete}
                  className="px-3 py-1 text-xs bg-red-100 dark:bg-red-800 text-red-700 dark:text-red-300 rounded-md hover:bg-red-200 dark:hover:bg-red-700"
                >
                  {t("items.deleteAll")}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Summary Strip */}
      {items.length > 0 && (() => {
        const totalQty = items.reduce((s, c) => s + (c.quantity ?? 0), 0);
        const readyCount = items.filter((c) => c.status === "HARVESTED" || c.status === "STORED").length;
        const readyQty = items.filter((c) => c.status === "HARVESTED" || c.status === "STORED").reduce((s, c) => s + (c.quantity ?? 0), 0);
        return (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <KPI label={t("items.trackedVarieties")} value={items.length} meta={`${itemResources.length} resource links`} icon={<Sprout size={17} />} />
            <KPI label={t("items.totalVolume")} value={`${totalQty.toLocaleString()} units`} meta="Across all stages" icon={<Package size={17} />} />
            <KPI label={t("items.harvestedStored")} value={`${readyQty.toLocaleString()} units`} meta={`${readyCount} ready batches`} icon={<Warehouse size={17} />} />
          </div>
        );
      })()}

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
        <SearchBar
          placeholder={`Search ${domain.terms.items.toLowerCase()} by name...`}
          onSearch={setSearchQuery}
          delay={300}
          className="flex-1 min-w-48"
        />
        <select
          aria-label={`Filter by ${domain.terms.item.toLowerCase()} status`}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as ItemStatus | "ALL")}
          className="input w-full sm:w-44"
        >
          <option value="ALL">{t("items.allStatuses")} ({items.length})</option>
          {domain.statuses.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </div>

      <SavedViewsBar
        entity="items"
        currentView={{ filters: { searchQuery, statusFilter } }}
        onApplyView={(v) => {
          const f = v.filters ?? {};
          setSearchQuery(typeof f.searchQuery === "string" ? f.searchQuery : "");
          setStatusFilter(typeof f.statusFilter === "string" ? (f.statusFilter as ItemStatus | "ALL") : "ALL");
        }}
      />

      {/* Table */}
      {isLoading && items.length === 0 ? (
        <SkeletonTable rows={5} cols={5} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Plus size={28} />}
          title={t("items.noItemsYet")}
          description={canManage ? "Add your first item to start allocating it to warehouses." : "Ask an Admin or Manager to add a item."}
          action={canManage ? <button onClick={() => setCreateOpen(true)} className="btn btn-primary"><Plus size={15} /> {t("items.addItem")}</button> : undefined}
        />
      ) : (
      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr style={{ borderBottom: "1px solid var(--border)", background: "var(--surface-hover)" }}>
              {bulkSelectMode && (
                <th scope="col" className="px-5 py-3.5">
                  <input 
                    type="checkbox" aria-label={t("items.selectAllItemsOnThis")}
                    checked={selectedItems.size === paginatedData.items.length && paginatedData.items.length > 0}
                    onChange={toggleSelectAll}
                    className="rounded border-[var(--border)] text-[var(--brand-600)] focus:ring-[var(--brand-500)]"
                  />
                </th>
              )}
              <th scope="col" className="text-left px-5 py-3.5 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>{t("allocationDetail.name")}</th>
              <th scope="col" className="text-left px-5 py-3.5 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>{t("itemDetail.quantity")}</th>
              <th scope="col" className="text-left px-5 py-3.5 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>{t("allocationDetail.status")}</th>
              <th scope="col" className="text-left px-5 py-3.5 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>{t("nav.resources")}</th>
              {listCustomFields.map((f) => (
                <th key={f._id} scope="col" className="text-left px-5 py-3.5 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
                  {f.name}
                </th>
              ))}
              <th scope="col" className="text-left px-5 py-3.5 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>{t("salesOrders.created")}</th>
              <th scope="col" className="px-5 py-3.5"><span className="sr-only">{t("common.actions")}</span></th>
            </tr>
          </thead>
          <tbody>
            {paginatedData.items.length === 0 && (
              <tr><td colSpan={bulkSelectMode ? 7 : 6} className="text-center py-10" style={{ color: "var(--text-muted)" }}>{t("items.noItemsMatchYourFilters")}</td></tr>
            )}
            {paginatedData.items.map((c) => {
              const linkedCount = itemResources.filter((cr) => cr.itemId === c._id).length;
              const optimisticUpdate = optimisticUpdates.get(c._id);
              const displayStatus = optimisticUpdate?.status || c.status;
              
              return (
                <tr key={c._id} className="table-row" style={{ borderBottom: "1px solid var(--border-light)" }}>
                  {bulkSelectMode && (
                    <td className="px-5 py-4">
                      <input 
                        type="checkbox" 
                        aria-label={`Select ${c.name}`}
                        checked={selectedItems.has(c._id)}
                        onChange={() => toggleItemSelection(c._id)}
                        className="rounded border-[var(--border)] text-[var(--brand-600)] focus:ring-[var(--brand-500)]"
                      />
                    </td>
                  )}
                  <td className="px-5 py-4 font-medium" style={{ color: "var(--text-primary)" }}>
                    <button onClick={() => navigate(`/items/${c._id}`)} className="text-[var(--brand-700)] hover:underline">{c.name}</button>
                  </td>
                  <td className="px-5 py-4" style={{ color: "var(--text-secondary)" }}>{(c.quantity ?? 0).toLocaleString()} units</td>
                  <td className="px-5 py-4">
                    <div className="relative inline-block">
                      <select aria-label={`Status for ${c.name}`} value={displayStatus} onChange={(e) => handleStatusChange(c._id, e.target.value as ItemStatus)}
                        style={{
                          backgroundColor: (STATUS_STYLE[displayStatus] ?? STATUS_STYLE.PLANTED).bg,
                          color: (STATUS_STYLE[displayStatus] ?? STATUS_STYLE.PLANTED).text,
                          borderColor: (STATUS_STYLE[displayStatus] ?? STATUS_STYLE.PLANTED).border,
                        }}
                        className={`appearance-none pr-6 pl-2.5 py-1 rounded-md text-xs font-medium border cursor-pointer ${
                          optimisticUpdate ? 'ring-2 ring-[var(--accent)]' : ''
                        }`}>
                        {domain.statuses.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                        {!domain.statuses.some((s) => s.value === displayStatus) && (
                          <option value={displayStatus}>{getStatusMeta(displayStatus, selectedOrganization?.industry).label}</option>
                        )}
                      </select>
                      <ChevronDown size={11} className="absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      {optimisticUpdate && <Check size={12} className="absolute -right-2 -top-2 text-[var(--brand-600)]" />}
                    </div>
                  </td>
                  <td className="px-5 py-4">
                    <button
                      onClick={() => setResourcesTarget(c)}
                      className={`text-xs hover:underline ${
                        linkedCount > 0
                          ? "text-[var(--accent-text)] font-medium"
                          : "text-[var(--text-muted)]"
                      }`}
                    >
                      {linkedCount} linked
                    </button>
                  </td>
                  {listCustomFields.map((f) => (
                    <td key={f._id} className="px-5 py-4 text-xs text-[var(--text-secondary)]">
                      {formatCustomFieldValue(c.customFields?.[f.key])}
                    </td>
                  ))}
                  <td className="px-5 py-4" style={{ color: "var(--text-muted)" }}>{new Date(c.createdAt).toLocaleDateString()}</td>
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-1 justify-end">
                      <button onClick={() => navigate(`/items/${c._id}`)} className="btn-ghost p-1.5 rounded-lg text-[var(--text-muted)] hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 transition-all" title={t("items.viewDetails")} aria-label={`View ${c.name}`}><Eye size={15} aria-hidden="true" /></button>
                      {canManage && <button onClick={() => setEditTarget(c)} className="btn-ghost p-1.5 rounded-lg text-[var(--text-muted)] hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-500/10 transition-all" aria-label={`Edit ${c.name}`}><Pencil size={15} aria-hidden="true" /></button>}
                      {canManage && <button onClick={() => setDeleteTarget(c)} className="btn-ghost p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-all" aria-label={`Delete ${c.name}`}><Trash2 size={15} aria-hidden="true" /></button>}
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

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title={`Add ${domain.terms.item}`}>
        <ItemForm itemLabel={domain.terms.item} customFieldDefs={customFieldDefs} categories={categories} units={units} parentItems={items} onSubmit={handleCreate} onClose={() => setCreateOpen(false)} />
      </Modal>

      <Modal open={!!editTarget} onClose={() => setEditTarget(null)} title={`Edit ${domain.terms.item}`}>
        {editTarget && (
          <ItemForm
            itemLabel={domain.terms.item}
            customFieldDefs={customFieldDefs}
            categories={categories}
            units={units}
            parentItems={items}
            editingItemId={editTarget._id}
            initial={{
              name: editTarget.name,
              quantity: String(editTarget.quantity),
              sku: editTarget.sku ?? "",
              barcode: editTarget.barcode ?? "",
              category: editTarget.category ?? "",
              categoryId: editTarget.categoryId ?? "",
              parentItemId: editTarget.parentItemId ?? "",
              variantSize: editTarget.variantAttributes?.size ?? "",
              variantColour: editTarget.variantAttributes?.colour ?? "",
              unit: editTarget.unit ?? "",
              baseUnitId: editTarget.baseUnitId ?? "",
              purchaseUnitId: editTarget.purchaseUnitId ?? "",
              salesUnitId: editTarget.salesUnitId ?? "",
              unitCost: editTarget.unitCost !== undefined ? String(editTarget.unitCost) : "",
              customFields: editTarget.customFields,
            }}
            onSubmit={handleEdit}
            onClose={() => setEditTarget(null)}
          />
        )}
      </Modal>

      <Modal open={!!resourcesTarget} onClose={() => setResourcesTarget(null)} title={t("items.manageResources")}>
        {resourcesTarget && (
          <ResourceLinkPanel
            item={resourcesTarget}
            resources={resources}
            itemResources={itemResources}
            onLink={(resourceId, qty) => handleLink(resourcesTarget._id, resourceId, qty)}
            onUnlink={(resourceId) => handleUnlink(resourcesTarget._id, resourceId)}
            canManage={canManage}
          />
        )}
      </Modal>

      <CsvImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title={`Import ${domain.terms.items} from CSV`}
        templateFilename="items_template.csv"
        templateCsv={`name,quantity,status,sku,unit\nSample Item A,250,${domain.statuses[0]?.value ?? "PLANTED"},SKU-001,units`}
        expectedColumns={["name", "quantity", "status (optional)", "sku (optional)", "unit (optional)"]}
        parseRow={(cells, headers) => {
          const idx = (k: string) => headers.indexOf(k);
          const name = (idx("name") >= 0 ? cells[idx("name")] : cells[0]) ?? "";
          const qtyRaw = (idx("quantity") >= 0 ? cells[idx("quantity")] : cells[1]) ?? "";
          const statusRaw = (idx("status") >= 0 ? cells[idx("status")] : cells[2])?.toUpperCase();
          const sku = (idx("sku") >= 0 ? cells[idx("sku")] : cells[3]) || undefined;
          const unit = (idx("unit") >= 0 ? cells[idx("unit")] : cells[4]) || undefined;
          const quantity = Number(qtyRaw);
          if (!name.trim()) return { error: "Missing name" };
          if (!Number.isFinite(quantity) || quantity < 0) return { error: "Quantity must be >= 0" };
          const validStatus = domain.statuses.find((s) => s.value === statusRaw)?.value ?? domain.statuses[0]?.value;
          const customFields: Record<string, string | number | boolean | string[]> = {};
          for (const def of customFieldDefs ?? []) {
            const colIdx = headers.indexOf(def.key) >= 0 ? headers.indexOf(def.key) : headers.indexOf(`cf_${def.key}`);
            if (colIdx < 0 || cells[colIdx] === undefined || cells[colIdx] === "") continue;
            const raw = cells[colIdx];
            if (def.fieldType === "number" || def.fieldType === "currency") customFields[def.key] = Number(raw);
            else if (def.fieldType === "boolean") customFields[def.key] = raw.toLowerCase() === "true" || raw.toLowerCase() === "yes" || raw === "1";
            else if (def.fieldType === "multiselect") customFields[def.key] = raw.split(";").map((s) => s.trim()).filter(Boolean);
            else customFields[def.key] = raw;
          }
          return {
            row: {
              name: name.trim(),
              quantity,
              status: validStatus,
              sku,
              unit,
              customFields: Object.keys(customFields).length > 0 ? customFields : undefined,
            },
          };
        }}
        onImport={async (rows) => {
          if (!currentOrgId) throw new Error("No organization selected");
          const res = await bulkImportItems({ organizationId: currentOrgId, rows });
          addToast(t("common.importedCount", { count: res.imported, what: domain.terms.items.toLowerCase() }), "success");
          return res;
        }}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title={t("items.deleteItem")}
        message={`Are you sure you want to delete "${deleteTarget?.name}"? This cannot be undone.`}
      />

      <BarcodeScannerModal
        open={scanOpen}
        onClose={() => setScanOpen(false)}
        onSelect={(res) => {
          if (res.kind === "item") navigate(`/items/${res.item._id}`);
          else if (res.kind === "lot" && res.item) navigate(`/items/${res.item._id}`);
          else if (res.kind === "resource") navigate("/resources");
        }}
      />
    </div>
  );
}
