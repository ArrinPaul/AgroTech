import { useTranslation } from "react-i18next";
import { useState } from "react";
import type { Item, Resource, ItemResource } from "../../types";

export function ResourceLinkPanel({
  item,
  resources,
  itemResources,
  onLink,
  onUnlink,
  canManage,
}: {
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
      <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
        {t("items.manageResourceRequirementsFor")} <strong>{item.name}</strong>.
      </p>
      {linked.length === 0 ? (
        <p className="text-sm italic" style={{ color: "var(--text-muted)" }}>
          {t("items.noResourcesLinkedYet")}
        </p>
      ) : (
        <div className="space-y-2">
          {linked.map((cr) => {
            const res = resources.find((r) => r._id === cr.resourceId);
            return (
              <div
                key={cr._id}
                className="flex items-center justify-between rounded-lg px-3 py-2"
                style={{ background: "var(--surface-hover)" }}
              >
                <div>
                  <p
                    className="text-sm font-medium"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {res?.name ?? cr.resourceId}
                  </p>
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                    {cr.requiredQuantity} units / allocation unit
                  </p>
                </div>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => onUnlink(cr.resourceId)}
                    aria-label={`Unlink ${res?.name ?? "resource"}`}
                    className="text-xs text-[var(--status-danger-text)] hover:text-rose-700"
                  >
                    {t("items.unlink")}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
      {canManage && (
        <div
          className="pt-3"
          style={{ borderTop: "1px solid var(--border-light)" }}
        >
          <p
            className="text-xs font-medium mb-2"
            style={{ color: "var(--text-secondary)" }}
          >
            {t("items.linkAResource")}
          </p>
          <div className="flex gap-2">
            <select
              aria-label={t("items.resourceToLink")}
              value={selRes}
              onChange={(e) => setSelRes(e.target.value)}
              className="input flex-1"
            >
              <option value="">{t("items.selectResource")}</option>
              {resources
                .filter((r) => !linkedIds.has(r._id))
                .map((r) => (
                  <option key={r._id} value={r._id}>
                    {r.name} ({r.type})
                  </option>
                ))}
            </select>
            <input
              type="number"
              min={0.01}
              step="any"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              className="input w-24"
              aria-label={t("items.requiredQuantityPerAllocatedUnit")}
              placeholder={t("items.qty")}
            />
            <button
              type="button"
              disabled={!selRes || !(Number(qty) > 0)}
              onClick={() => {
                onLink(selRes, Number(qty));
                setSelRes("");
                setQty("1");
              }}
              className="btn btn-primary disabled:opacity-40"
            >
              {t("items.link")}
            </button>
          </div>
          <p
            className="text-[11px] mt-1.5"
            style={{ color: "var(--text-muted)" }}
          >
            {t("items.quantityOfTheResourceConsumed")}
          </p>
        </div>
      )}
    </div>
  );
}
