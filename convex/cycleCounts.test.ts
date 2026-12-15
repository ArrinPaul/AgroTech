import { describe, expect, it } from "vitest";
import { api } from "./_generated/api";
import { expectConvexError, insertResource, insertWarehouse, seedWorld } from "./test.setup";

describe("cycleCounts & stock adjustments with approval", () => {
  it("computes variance, enforces manager approval, and adjusts stock through the ledger", async () => {
    const { a, t } = await seedWorld();
    const whId = await insertWarehouse(t, a.orgId, { totalCapacity: 500 });
    const itemId = await a.as.MANAGER.mutation(api.items.createItem, {
      organizationId: a.orgId,
      name: "Steel Rod",
      quantity: 100,
    });
    const resId = await insertResource(t, a.orgId, { stockQuantity: 60 });

    await a.as.OPERATOR.mutation(api.allocations.allocateCropToWarehouse, {
      itemId,
      warehouseId: whId,
      quantity: 50,
      organizationId: a.orgId,
    });

    const ccId = await a.as.OPERATOR.mutation(api.cycleCounts.createCycleCount, {
      organizationId: a.orgId,
      warehouseId: whId,
      targets: [
        { entityType: "item", entityId: itemId },
        { entityType: "resource", entityId: resId },
      ],
    });

    const list1 = await a.as.OPERATOR.query(api.cycleCounts.listCycleCounts, { organizationId: a.orgId });
    const itemLine = list1[0].lines.find((l) => l.entityType === "item")!;
    const resLine = list1[0].lines.find((l) => l.entityType === "resource")!;
    expect(itemLine.expectedQuantity).toBe(50);
    expect(resLine.expectedQuantity).toBe(60);

    await a.as.OPERATOR.mutation(api.cycleCounts.submitCycleCount, {
      id: ccId,
      counts: [
        { lineId: itemLine._id, countedQuantity: 45, reason: "Damaged units" },
        { lineId: resLine._id, countedQuantity: 65, reason: "Found extra pack" },
      ],
    });

    // OPERATOR cannot approve
    await expectConvexError(
      a.as.OPERATOR.mutation(api.cycleCounts.approveCycleCount, { id: ccId }),
      /Permission denied/
    );

    // MANAGER approves -> adjusts item (-5) and resource (+5) via ledger
    await a.as.MANAGER.mutation(api.cycleCounts.approveCycleCount, { id: ccId });

    const itemAfter = await a.as.OPERATOR.query(api.items.getItem, { id: itemId });
    const resAfter = await a.as.OPERATOR.query(api.resources.getResource, { id: resId });
    expect(itemAfter.quantity).toBe(95);
    expect(resAfter.stockQuantity).toBe(65);

    const itemMovements = await a.as.OPERATOR.query(api.stockMovements.listStockMovements, {
      organizationId: a.orgId,
      entityType: "item",
      entityId: itemId,
    });
    expect(itemMovements.reduce((s, m) => s + m.delta, 0)).toBe(95);
  });

  it("leaves stock unchanged when a cycle count is rejected", async () => {
    const { a, t } = await seedWorld();
    const whId = await insertWarehouse(t, a.orgId, { totalCapacity: 500 });
    const resId = await insertResource(t, a.orgId, { stockQuantity: 40 });

    const ccId = await a.as.OPERATOR.mutation(api.cycleCounts.createCycleCount, {
      organizationId: a.orgId,
      warehouseId: whId,
      targets: [{ entityType: "resource", entityId: resId }],
    });
    const list = await a.as.OPERATOR.query(api.cycleCounts.listCycleCounts, { organizationId: a.orgId });
    await a.as.OPERATOR.mutation(api.cycleCounts.submitCycleCount, {
      id: ccId,
      counts: [{ lineId: list[0].lines[0]._id, countedQuantity: 10 }],
    });
    await a.as.MANAGER.mutation(api.cycleCounts.rejectCycleCount, { id: ccId });

    const resAfter = await a.as.OPERATOR.query(api.resources.getResource, { id: resId });
    expect(resAfter.stockQuantity).toBe(40);
  });
});
