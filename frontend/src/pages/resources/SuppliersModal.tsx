import { useTranslation } from "react-i18next";
import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { getFriendlyErrorMessage } from "../../utils/errors";
import { useToast } from "../../components/Toast";
import { Button } from "../../components/ui";
import { CustomFieldsInput } from "../../components/CustomFieldsInput";
import {
  formatCustomFieldValue,
  useCustomFieldsForEntity,
} from "../../hooks/useCustomFields";
import type { CustomFieldValue } from "../../types";

export function SuppliersModal({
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
  const [supplierCustomFields, setSupplierCustomFields] = useState<
    Record<string, CustomFieldValue>
  >({});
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
        customFields:
          Object.keys(supplierCustomFields).length > 0
            ? supplierCustomFields
            : undefined,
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
        <form
          onSubmit={handleAdd}
          className="grid grid-cols-1 sm:grid-cols-3 gap-2"
        >
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="input"
            placeholder={t("resources.supplierName")}
          />
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="input"
            placeholder={t("resources.contactEmail")}
          />
          <div className="flex gap-2">
            <input
              type="number"
              min={0}
              value={leadTime}
              onChange={(e) => setLeadTime(e.target.value)}
              className="input"
              placeholder={t("resources.leadDays")}
            />
            <Button
              type="submit"
              variant="primary"
              disabled={saving || !name.trim()}
            >
              {t("resources.add")}
            </Button>
          </div>
          <div className="sm:col-span-3">
            <CustomFieldsInput
              defs={supplierFieldDefs}
              values={supplierCustomFields}
              onChange={setSupplierCustomFields}
            />
          </div>
        </form>
      )}
      <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-md max-h-64 overflow-y-auto">
        {!suppliers ? (
          <p className="p-4 text-xs text-[var(--text-muted)]">
            {t("resources.loadingSuppliers")}
          </p>
        ) : suppliers.length === 0 ? (
          <p className="p-4 text-xs text-[var(--text-muted)]">
            {t("resources.noSuppliersYet")}
          </p>
        ) : (
          suppliers.map((s) => (
            <div
              key={s._id}
              className="px-3.5 py-2.5 flex items-center justify-between text-xs"
            >
              <div>
                <span className="font-medium text-[var(--text-primary)]">
                  {s.name}
                </span>
                {s.contactEmail && (
                  <span className="ml-2 text-[var(--text-secondary)]">
                    · {s.contactEmail}
                  </span>
                )}
                {s.leadTimeDays !== undefined && (
                  <span className="ml-2 text-[var(--text-muted)]">
                    ({s.leadTimeDays}d lead)
                  </span>
                )}
                {supplierFieldDefs
                  .filter((f) => f.showInList)
                  .map((f) => (
                    <span key={f._id} className="ml-2 text-[var(--text-muted)]">
                      {f.name}:{" "}
                      {formatCustomFieldValue(
                        (
                          s as {
                            customFields?: Record<string, CustomFieldValue>;
                          }
                        ).customFields?.[f.key],
                      )}
                    </span>
                  ))}
              </div>
              {canManage && (
                <button
                  type="button"
                  onClick={() =>
                    deleteSupplier({ id: s._id })
                      .then(() =>
                        addToast(t("resources.supplierRemoved"), "info"),
                      )
                      .catch((e) =>
                        addToast(getFriendlyErrorMessage(e), "error"),
                      )
                  }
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
        <button type="button" onClick={onClose} className="btn btn-secondary">
          {t("common.close")}
        </button>
      </div>
    </div>
  );
}
