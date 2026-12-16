import { useTranslation } from "react-i18next";
import { useState, useId } from "react";
import type { Resource } from "../../types";

export function AdjustStockModal({
  resource,
  onAdjust,
  onClose,
}: {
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
      <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
        {t("resources.currentStock")}{" "}
        <strong style={{ color: "var(--text-primary)" }}>
          {resource.stockQuantity}
        </strong>{" "}
        units
      </p>
      <div>
        <label
          htmlFor={`${uid}-f4`}
          className="block text-[13px] font-medium mb-1.5"
          style={{ color: "var(--text-secondary)" }}
        >
          {t("resources.adjustmentAddDeduct")}
        </label>
        <input
          id={`${uid}-f4`}
          type="number"
          value={delta}
          onChange={(e) => setDelta(e.target.value)}
          className="input"
        />
      </div>
      <p
        className={`text-sm ${preview < 0 ? "text-[var(--status-danger-text)]" : ""}`}
        style={preview >= 0 ? { color: "var(--text-secondary)" } : undefined}
      >
        {t("resources.result")} <strong>{preview}</strong> units{" "}
        {preview < 0 && "(invalid)"}
      </p>
      <div className="flex justify-end gap-3">
        <button type="button" onClick={onClose} className="btn btn-secondary">
          {t("common.cancel")}
        </button>
        <button
          type="button"
          disabled={preview < 0 || numDelta === 0}
          onClick={() => {
            onAdjust(numDelta);
            onClose();
          }}
          className="btn btn-primary disabled:opacity-40"
        >
          {t("resources.apply")}
        </button>
      </div>
    </div>
  );
}
