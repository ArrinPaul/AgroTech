import { useTranslation } from "react-i18next";
import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { SlidersHorizontal, Trash2 } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import { useOrganization } from "../../contexts/OrganizationContext";
import { usePermissions } from "../../hooks/usePermissions";
import { useToast } from "../../components/Toast";
import { getFriendlyErrorMessage } from "../../utils/errors";
import { Button } from "../../components/ui";

export default function CustomFieldsSection() {
  const { t } = useTranslation();
  const { currentOrgId } = useOrganization();
  const { isAdmin } = usePermissions();
  const customFields = useQuery(
    api.customFields.listCustomFields,
    currentOrgId ? { organizationId: currentOrgId } : "skip",
  );
  const createCustomField = useMutation(api.customFields.createCustomField);
  const deleteCustomField = useMutation(api.customFields.deleteCustomField);
  const { addToast } = useToast();
  const [cfName, setCfName] = useState("");
  const [cfType, setCfType] = useState<
    "text" | "number" | "boolean" | "select" | "date"
  >("text");
  const [cfCategory, setCfCategory] = useState("");
  const [cfOptions, setCfOptions] = useState("");
  const [cfRequired, setCfRequired] = useState(false);
  const [creatingCf, setCreatingCf] = useState(false);
  async function handleCreateCustomField(e: React.FormEvent) {
    e.preventDefault();
    if (!currentOrgId || !cfName.trim()) return;
    setCreatingCf(true);
    try {
      await createCustomField({
        organizationId: currentOrgId,
        name: cfName.trim(),
        fieldType: cfType,
        category: cfCategory.trim() || undefined,
        options:
          cfType === "select"
            ? cfOptions
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean)
            : undefined,
        required: cfRequired,
      });
      setCfName("");
      setCfCategory("");
      setCfOptions("");
      setCfRequired(false);
      addToast(t("customFieldsPage.customFieldCreated"), "success");
    } catch (err) {
      addToast(getFriendlyErrorMessage(err), "error");
    } finally {
      setCreatingCf(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="card overflow-hidden">
        <div className="px-5 py-3 border-b border-[var(--border)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <SlidersHorizontal
              size={14}
              style={{ color: "var(--accent)" }}
              aria-hidden="true"
            />
            <h2 className="text-xs font-semibold text-[var(--text-muted)]">
              {t("team.customItemFields")}
            </h2>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-[var(--text-muted)]">
              {customFields?.length ?? 0} defined
            </span>
            {isAdmin && (
              <a
                href="/custom-fields"
                className="text-xs text-[var(--accent-text)] hover:underline"
              >
                Manage all entities →
              </a>
            )}
          </div>
        </div>
        {isAdmin && (
          <form
            onSubmit={handleCreateCustomField}
            className="p-4 border-b border-[var(--border)] flex flex-wrap items-end gap-2.5"
          >
            <input
              type="text"
              required
              value={cfName}
              onChange={(e) => setCfName(e.target.value)}
              placeholder={t("team.fieldNameEGLot")}
              className="input text-xs w-44"
              aria-label={t("team.customFieldName")}
            />
            <select
              value={cfType}
              onChange={(e) => setCfType(e.target.value as typeof cfType)}
              className="input text-xs w-28"
              aria-label={t("team.customFieldType")}
            >
              <option value="text">{t("team.text")}</option>
              <option value="number">{t("team.number")}</option>
              <option value="boolean">{t("team.yesNo")}</option>
              <option value="select">{t("team.select")}</option>
              <option value="date">{t("itemDetail.date")}</option>
            </select>
            <input
              type="text"
              value={cfCategory}
              onChange={(e) => setCfCategory(e.target.value)}
              placeholder={t("team.categoryOptional")}
              className="input text-xs w-36"
              aria-label={t("team.customFieldCategory")}
            />
            {cfType === "select" && (
              <input
                type="text"
                value={cfOptions}
                onChange={(e) => setCfOptions(e.target.value)}
                placeholder={t("team.optionsCommaSeparated")}
                className="input text-xs w-44"
                aria-label={t("team.customFieldOptions")}
              />
            )}
            <label className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)] px-1">
              <input
                type="checkbox"
                checked={cfRequired}
                onChange={(e) => setCfRequired(e.target.checked)}
              />
              {t("customFieldsPage.required")}
            </label>
            <Button type="submit" variant="secondary" loading={creatingCf}>
              {t("team.addField")}
            </Button>
          </form>
        )}
        {customFields && customFields.length > 0 && (
          <div className="divide-y divide-[var(--border)]">
            {customFields.map((f) => (
              <div
                key={f._id}
                className="px-5 py-2.5 flex items-center justify-between text-xs"
              >
                <div className="flex items-center gap-3">
                  <span className="font-medium text-[var(--text-primary)]">
                    {f.name}
                  </span>
                  <span className="font-mono text-[var(--text-muted)]">
                    {f.key}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-[var(--surface-hover)] text-[var(--text-secondary)]">
                    {f.fieldType}
                  </span>
                  {f.category && (
                    <span className="text-[var(--text-muted)]">
                      {t("team.category")} {f.category}
                    </span>
                  )}
                  {f.required && (
                    <span className="text-[var(--status-danger-text)] font-medium">
                      {t("customFieldsPage.required")}
                    </span>
                  )}
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => deleteCustomField({ id: f._id })}
                    className="text-[var(--status-danger-text)] hover:underline flex items-center gap-1"
                    aria-label={`Delete custom field ${f.name}`}
                  >
                    <Trash2 size={12} /> {t("warehouses.remove")}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
