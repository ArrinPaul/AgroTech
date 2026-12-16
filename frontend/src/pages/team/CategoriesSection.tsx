import { useTranslation } from "react-i18next";
import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { SlidersHorizontal, Trash2 } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { useOrganization } from "../../contexts/OrganizationContext";
import { usePermissions } from "../../hooks/usePermissions";
import { useToast } from "../../components/Toast";
import { getFriendlyErrorMessage } from "../../utils/errors";
import { Button } from "../../components/ui";

export default function CategoriesSection() {
  const { t } = useTranslation();
  const { currentOrgId } = useOrganization();
  const { isAdmin } = usePermissions();
  const categories = useQuery(
    api.itemCategories.listCategories,
    currentOrgId ? { organizationId: currentOrgId } : "skip",
  );
  const createCategory = useMutation(api.itemCategories.createCategory);
  const deleteCategory = useMutation(api.itemCategories.deleteCategory);
  const { addToast } = useToast();
  const [catName, setCatName] = useState("");
  const [catParentId, setCatParentId] = useState("");
  const [creatingCat, setCreatingCat] = useState(false);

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
              {t("team.itemCategories")}
            </h2>
          </div>
          <span className="text-xs text-[var(--text-muted)]">
            {categories?.length ?? 0} categories
          </span>
        </div>
        {isAdmin && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!currentOrgId || !catName.trim()) return;
              setCreatingCat(true);
              try {
                await createCategory({
                  organizationId: currentOrgId,
                  name: catName.trim(),
                  parentId: catParentId
                    ? (catParentId as Id<"itemCategories">)
                    : undefined,
                });
                setCatName("");
                setCatParentId("");
                addToast(t("team.categoryCreated"), "success");
              } catch (err) {
                addToast(getFriendlyErrorMessage(err), "error");
              } finally {
                setCreatingCat(false);
              }
            }}
            className="p-4 border-b border-[var(--border)] flex flex-wrap items-end gap-2.5"
          >
            <input
              type="text"
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder={t("team.categoryNameEGElectronics")}
              className="input text-xs w-48"
              aria-label={t("team.categoryName")}
            />
            <select
              value={catParentId}
              onChange={(e) => setCatParentId(e.target.value)}
              className="input text-xs w-44"
              aria-label={t("team.parentCategory")}
            >
              <option value="">{t("team.topLevelCategory")}</option>
              {(categories ?? []).map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </select>
            <Button type="submit" variant="secondary" loading={creatingCat}>
              {t("team.addCategory")}
            </Button>
          </form>
        )}
        {categories && categories.length > 0 && (
          <div className="divide-y divide-[var(--border)]">
            {categories.map((c) => {
              const parentName = c.parentId
                ? categories.find((p) => p._id === c.parentId)?.name
                : undefined;
              return (
                <div
                  key={c._id}
                  className="px-5 py-2.5 flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-[var(--text-primary)]">
                      {c.name}
                    </span>
                    {parentName && (
                      <span className="text-[var(--text-muted)]">
                        ↳ under {parentName}
                      </span>
                    )}
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() =>
                        deleteCategory({ id: c._id })
                          .then(() =>
                            addToast(t("team.categoryRemoved"), "info"),
                          )
                          .catch((err) =>
                            addToast(getFriendlyErrorMessage(err), "error"),
                          )
                      }
                      className="text-[var(--status-danger-text)] hover:underline flex items-center gap-1"
                    >
                      <Trash2 size={12} /> {t("warehouses.remove")}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
