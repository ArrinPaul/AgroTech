import { useTranslation } from "react-i18next";
import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Bookmark, Plus, Trash2, Users } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { useOrganization } from "../contexts/OrganizationContext";
import { useToast } from "./Toast";
import { getFriendlyErrorMessage } from "../utils/errors";
import { Button } from "./ui";

export interface SavedViewPayload {
  filters?: Record<string, unknown>;
  columns?: string[];
  sort?: { field: string; direction: "asc" | "desc" };
}

interface SavedViewsBarProps {
  entity: string;
  currentView: SavedViewPayload;
  onApplyView: (view: SavedViewPayload) => void;
}

export function SavedViewsBar({ entity, currentView, onApplyView }: SavedViewsBarProps) {
  const { t } = useTranslation();
  const { currentOrgId } = useOrganization();
  const { addToast } = useToast();
  const views = useQuery(
    api.savedViews.listSavedViews,
    currentOrgId ? { organizationId: currentOrgId, entity } : "skip"
  );
  const createView = useMutation(api.savedViews.createSavedView);
  const deleteView = useMutation(api.savedViews.deleteSavedView);

  const [savingOpen, setSavingOpen] = useState(false);
  const [name, setName] = useState("");
  const [shared, setShared] = useState(false);
  const [saving, setSaving] = useState(false);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!currentOrgId || !name.trim()) return;
    setSaving(true);
    try {
      await createView({
        organizationId: currentOrgId,
        entity,
        name: name.trim(),
        filters: currentView.filters,
        columns: currentView.columns,
        sort: currentView.sort,
        shared,
      });
      setName("");
      setShared(false);
      setSavingOpen(false);
      addToast(t("views.saved"), "success");
    } catch (err) {
      addToast(getFriendlyErrorMessage(err), "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: Id<"savedViews">) {
    try {
      await deleteView({ id });
      addToast(t("views.deleted"), "info");
    } catch (err) {
      addToast(getFriendlyErrorMessage(err), "error");
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <span className="inline-flex items-center gap-1 text-[var(--text-muted)] font-medium">
        <Bookmark size={13} aria-hidden="true" />
        {t("views.label")}
      </span>

      {(views ?? []).map((v) => (
        <div
          key={v._id}
          className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1"
        >
          <button
            type="button"
            onClick={() =>
              onApplyView({
                filters: v.filters as Record<string, unknown> | undefined,
                columns: v.columns,
                sort: v.sort,
              })
            }
            className="hover:underline text-[var(--text-primary)] font-medium inline-flex items-center gap-1"
          >
            {v.shared && <Users size={11} className="text-[var(--accent-text)]" aria-hidden="true" />}
            {v.name}
          </button>
          <button
            type="button"
            onClick={() => handleDelete(v._id)}
            aria-label={`Delete view ${v.name}`}
            className="text-[var(--text-muted)] hover:text-[var(--status-danger-text)] ml-1"
          >
            <Trash2 size={11} />
          </button>
        </div>
      ))}

      {!savingOpen ? (
        <Button variant="ghost" size="sm" onClick={() => setSavingOpen(true)}>
          <Plus size={12} aria-hidden="true" /> {t("views.save")}
        </Button>
      ) : (
        <form onSubmit={handleSave} className="inline-flex flex-wrap items-center gap-2">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("views.name")}
            className="input text-xs py-1 w-36"
          />
          <label className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={shared}
              onChange={(e) => setShared(e.target.checked)}
            />
            {t("views.share")}
          </label>
          <Button type="submit" variant="secondary" size="sm" loading={saving}>
            {t("common.save")}
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => setSavingOpen(false)}>
            {t("common.cancel")}
          </Button>
        </form>
      )}
    </div>
  );
}
