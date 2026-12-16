import i18n from "../i18n";
import { useTranslation } from "react-i18next";
import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Archive, Plus, RotateCcw, SlidersHorizontal } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { useOrganization } from "../contexts/OrganizationContext";
import { usePermissions } from "../hooks/usePermissions";
import { useToast } from "../components/Toast";
import { getFriendlyErrorMessage } from "../utils/errors";
import { Button, Card, EmptyState, PageHeader } from "../components/ui";
import type { CustomFieldEntityType, CustomFieldType } from "../types";

const ENTITY_TYPES: { value: CustomFieldEntityType; label: string }[] = [
  { value: "item", get label() { return i18n.t("nav.items"); } },
  { value: "warehouse", get label() { return i18n.t("nav.warehouses"); } },
  { value: "supplier", get label() { return i18n.t("resources.suppliers"); } },
  { value: "lot", get label() { return i18n.t("customFieldsPage.lotsBatches"); } },
  { value: "salesOrder", get label() { return i18n.t("nav.salesOrders"); } },
  { value: "purchaseOrder", get label() { return i18n.t("resources.purchaseOrders"); } },
  { value: "workOrder", get label() { return i18n.t("nav.workOrders"); } },
];

const FIELD_TYPES: { value: CustomFieldType; label: string }[] = [
  { value: "text", get label() { return i18n.t("team.text"); } },
  { value: "longtext", get label() { return i18n.t("customFieldsPage.longText"); } },
  { value: "number", get label() { return i18n.t("team.number"); } },
  { value: "currency", get label() { return i18n.t("customFieldsPage.currency"); } },
  { value: "boolean", get label() { return i18n.t("customFieldsPage.yesNo"); } },
  { value: "select", get label() { return i18n.t("team.select"); } },
  { value: "multiselect", get label() { return i18n.t("customFieldsPage.multiSelect"); } },
  { value: "date", get label() { return i18n.t("itemDetail.date"); } },
  { value: "reference", get label() { return i18n.t("customFieldsPage.reference"); } },
];

export default function CustomFieldsPage() {
  const { t } = useTranslation();
  const { currentOrgId } = useOrganization();
  const { isAdmin } = usePermissions();
  const { addToast } = useToast();

  const [selectedEntity, setSelectedEntity] = useState<CustomFieldEntityType>("item");
  const [showArchived, setShowArchived] = useState(false);

  const defs = useQuery(
    api.customFields.listCustomFields,
    currentOrgId
      ? { organizationId: currentOrgId, entityType: selectedEntity, includeArchived: showArchived }
      : "skip"
  );

  const createField = useMutation(api.customFields.createCustomField);
  const archiveField = useMutation(api.customFields.archiveCustomField);
  const updateField = useMutation(api.customFields.updateCustomField);

  const [name, setName] = useState("");
  const [fieldType, setFieldType] = useState<CustomFieldType>("text");
  const [optionsStr, setOptionsStr] = useState("");
  const [referenceEntityType, setReferenceEntityType] = useState<"item" | "warehouse" | "supplier" | "lot">("item");
  const [category, setCategory] = useState("");
  const [minStr, setMinStr] = useState("");
  const [maxStr, setMaxStr] = useState("");
  const [pattern, setPattern] = useState("");
  const [required, setRequired] = useState(false);
  const [unique, setUnique] = useState(false);
  const [showInList, setShowInList] = useState(true);
  const [searchable, setSearchable] = useState(false);
  const [creating, setCreating] = useState(false);

  if (!isAdmin) {
    return (
      <div className="space-y-5">
        <PageHeader title={t("customFieldsPage.customFields")} description="Admin access required to manage schema extensions." />
        <Card className="p-6 text-sm text-[var(--text-secondary)]">
          {t("customFieldsPage.onlyOrganizationAdministratorsCanCreate")}
        </Card>
      </div>
    );
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!currentOrgId || !name.trim()) return;
    setCreating(true);
    try {
      const isSelect = fieldType === "select" || fieldType === "multiselect";
      await createField({
        organizationId: currentOrgId,
        entityType: selectedEntity,
        name: name.trim(),
        fieldType,
        options: isSelect
          ? optionsStr.split(",").map((s) => s.trim()).filter(Boolean)
          : undefined,
        referenceEntityType: fieldType === "reference" ? referenceEntityType : undefined,
        category: selectedEntity === "item" ? category.trim() || undefined : undefined,
        min: minStr !== "" ? Number(minStr) : undefined,
        max: maxStr !== "" ? Number(maxStr) : undefined,
        pattern: pattern.trim() || undefined,
        required,
        unique,
        showInList,
        searchable,
      });
      setName("");
      setOptionsStr("");
      setCategory("");
      setMinStr("");
      setMaxStr("");
      setPattern("");
      setRequired(false);
      setUnique(false);
      addToast(t("customFieldsPage.customFieldCreated"), "success");
    } catch (err) {
      addToast(getFriendlyErrorMessage(err), "error");
    } finally {
      setCreating(false);
    }
  }

  async function handleArchive(id: Id<"customFieldDefinitions">) {
    try {
      await archiveField({ id });
      addToast(t("customFieldsPage.customFieldArchived"), "info");
    } catch (err) {
      addToast(getFriendlyErrorMessage(err), "error");
    }
  }

  async function handleRestore(id: Id<"customFieldDefinitions">) {
    try {
      await updateField({ id, archived: false });
      addToast(t("customFieldsPage.customFieldRestored"), "success");
    } catch (err) {
      addToast(getFriendlyErrorMessage(err), "error");
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("customFieldsPage.customFields")}
        description="Extend entities with validated metadata fields without code."
        actions={
          <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
            />
            {t("customFieldsPage.showArchived")}
          </label>
        }
      />

      {/* Entity selector tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-[var(--border)] pb-3">
        {ENTITY_TYPES.map((ent) => {
          const active = selectedEntity === ent.value;
          return (
            <button
              key={ent.value}
              type="button"
              onClick={() => setSelectedEntity(ent.value)}
              className={`px-3 py-1.5 rounded-[var(--radius-sm)] text-xs font-medium border transition-colors ${
                active
                  ? "bg-[var(--accent-subtle)] text-[var(--accent-text)] border-[var(--accent)]"
                  : "bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border)] hover:bg-[var(--surface-hover)]"
              }`}
            >
              {ent.label}
            </button>
          );
        })}
      </div>

      {/* Create form */}
      <Card className="p-5">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="flex items-center gap-2">
            <SlidersHorizontal size={15} style={{ color: "var(--accent)" }} aria-hidden="true" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {t("customFieldsPage.addFieldTo")} {ENTITY_TYPES.find((e) => e.value === selectedEntity)?.label}
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                {t("customFieldsPage.fieldName")}
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("customFieldsPage.eGCertificationId")}
                className="input text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                {t("customFieldsPage.fieldType")}
              </label>
              <select
                value={fieldType}
                onChange={(e) => setFieldType(e.target.value as CustomFieldType)}
                className="input text-xs"
              >
                {FIELD_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            {(fieldType === "select" || fieldType === "multiselect") && (
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  {t("customFieldsPage.optionsCommaSeparated")}
                </label>
                <input
                  type="text"
                  required
                  value={optionsStr}
                  onChange={(e) => setOptionsStr(e.target.value)}
                  placeholder={t("customFieldsPage.gradeAGradeBGrade")}
                  className="input text-xs"
                />
              </div>
            )}

            {fieldType === "reference" && (
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  {t("customFieldsPage.targetEntity")}
                </label>
                <select
                  value={referenceEntityType}
                  onChange={(e) =>
                    setReferenceEntityType(e.target.value as "item" | "warehouse" | "supplier" | "lot")
                  }
                  className="input text-xs"
                >
                  <option value="item">{t("customFieldsPage.item")}</option>
                  <option value="warehouse">{t("allocationDetail.warehouse")}</option>
                  <option value="supplier">{t("customFieldsPage.supplier")}</option>
                  <option value="lot">{t("customFieldsPage.lot")}</option>
                </select>
              </div>
            )}

            {selectedEntity === "item" && (
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  {t("customFieldsPage.itemCategoryOptional")}
                </label>
                <input
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder={t("customFieldsPage.allCategories")}
                  className="input text-xs"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                {t("customFieldsPage.minValueOrLength")}
              </label>
              <input
                type="number"
                step="any"
                value={minStr}
                onChange={(e) => setMinStr(e.target.value)}
                className="input text-xs tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                {t("customFieldsPage.maxValueOrLength")}
              </label>
              <input
                type="number"
                step="any"
                value={maxStr}
                onChange={(e) => setMaxStr(e.target.value)}
                className="input text-xs tabular-nums"
              />
            </div>

            {(fieldType === "text" || fieldType === "longtext") && (
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  {t("customFieldsPage.regexPattern")}
                </label>
                <input
                  type="text"
                  value={pattern}
                  onChange={(e) => setPattern(e.target.value)}
                  placeholder="e.g. ^[A-Z]{2}-[0-9]+$"
                  className="input text-xs font-mono"
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--text-secondary)]">
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={required} onChange={(e) => setRequired(e.target.checked)} />
                {t("customFieldsPage.required")}
              </label>
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={unique} onChange={(e) => setUnique(e.target.checked)} />
                {t("customFieldsPage.unique")}
              </label>
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={showInList} onChange={(e) => setShowInList(e.target.checked)} />
                {t("customFieldsPage.showInList")}
              </label>
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={searchable} onChange={(e) => setSearchable(e.target.checked)} />
                {t("customFieldsPage.searchable")}
              </label>
            </div>
            <Button type="submit" variant="primary" loading={creating}>
              <Plus size={14} aria-hidden="true" /> {t("customFieldsPage.addField")}
            </Button>
          </div>
        </form>
      </Card>

      {/* Existing definitions */}
      {!defs || defs.length === 0 ? (
        <EmptyState
          icon={<SlidersHorizontal size={28} />}
          title={t("customFieldsPage.noCustomFieldsDefined")}
          description="Add a field above to customize forms, list columns, and CSV imports for this entity."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-hover)] text-[var(--text-muted)] uppercase tracking-wider">
                  <th className="text-left px-4 py-3 font-semibold">{t("allocationDetail.name")}</th>
                  <th className="text-left px-4 py-3 font-semibold">{t("customFieldsPage.key")}</th>
                  <th className="text-left px-4 py-3 font-semibold">{t("customFieldsPage.type")}</th>
                  <th className="text-left px-4 py-3 font-semibold">{t("customFieldsPage.rules")}</th>
                  <th className="text-left px-4 py-3 font-semibold">{t("customFieldsPage.version")}</th>
                  <th className="text-right px-4 py-3 font-semibold">{t("common.actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {defs.map((f) => (
                  <tr key={f._id} className={f.archived ? "opacity-60" : ""}>
                    <td className="px-4 py-3 font-medium text-[var(--text-primary)]">{f.name}</td>
                    <td className="px-4 py-3 font-mono text-[var(--text-muted)]">{f.key}</td>
                    <td className="px-4 py-3">
                      <span className="px-1.5 py-0.5 rounded bg-[var(--surface-hover)] text-[var(--text-secondary)]">
                        {f.fieldType}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)] space-x-2">
                      {f.required && <span className="text-[var(--status-danger-text)] font-medium">{t("customFieldsPage.required")}</span>}
                      {f.unique && <span>{t("customFieldsPage.unique")}</span>}
                      {f.showInList && <span>{t("customFieldsPage.inList")}</span>}
                      {f.archived && <span className="text-[var(--status-warning-text)]">{t("customFieldsPage.archived")}</span>}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-[var(--text-muted)]">
                      v{f.version ?? 1}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {f.archived ? (
                        <button
                          type="button"
                          onClick={() => handleRestore(f._id)}
                          className="inline-flex items-center gap-1 text-[var(--accent-text)] hover:underline"
                        >
                          <RotateCcw size={12} /> {t("customFieldsPage.restore")}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleArchive(f._id)}
                          className="inline-flex items-center gap-1 text-[var(--status-danger-text)] hover:underline"
                        >
                          <Archive size={12} /> {t("customFieldsPage.archive")}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
