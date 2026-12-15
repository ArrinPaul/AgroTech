import { describe, expect, it } from "vitest";
import { api } from "./_generated/api";
import { insertCrop, insertWarehouse, seedWorld } from "./test.setup";

describe("batch/expiry tracking and custom reorder thresholds", () => {
  it("stores batchNumber and expiresAt on allocations", async () => {
    const { t, a } = await seedWorld();
    const whId = await insertWarehouse(t, a.orgId, { name: "Cold Room", totalCapacity: 500 });
    const cropId = await insertCrop(t, a.orgId, { name: "Vaccine Batch", quantity: 200 });
    const expiresAt = Date.now() + 30 * 86400000;

    const allocId = await a.as.OPERATOR.mutation(api.allocations.allocateCropToWarehouse, {
      itemId: cropId,
      warehouseId: whId,
      quantity: 50,
      batchNumber: "LOT-2026-09",
      expiresAt,
      organizationId: a.orgId,
    });

    const alloc = await a.as.OPERATOR.query(api.allocations.getAllocation, { id: allocId });
    expect(alloc?.batchNumber).toBe("LOT-2026-09");
    expect(alloc?.expiresAt).toBe(expiresAt);
  });

  it("triggers depletion alert using custom minStockThreshold and includes reorderQuantity hint", async () => {
    const { a } = await seedWorld();

    const resId = await a.as.MANAGER.mutation(api.resources.createResource, {
      name: "Thermal Labels",
      type: "PACKAGING",
      stockQuantity: 120,
      unit: "rolls",
      minStockThreshold: 150,
      reorderQuantity: 500,
      organizationId: a.orgId,
    });

    const res = await a.as.OPERATOR.query(api.resources.getResource, { id: resId });
    expect(res.minStockThreshold).toBe(150);
    expect(res.reorderQuantity).toBe(500);

    const alerts = await a.as.OPERATOR.query(api.alerts.listAlerts, { organizationId: a.orgId });
    expect(alerts.some((al) => al.type === "DEPLETION_ALERT" && al.message.includes("Suggested reorder: 500 rolls"))).toBe(true);
  });
});
