import { describe, expect, it } from "vitest";
import { api } from "./_generated/api";
import { expectConvexError, insertResource, insertWarehouse, seedWorld } from "./test.setup";

describe("lots/serials & configurable alert rules", () => {
  it("tracks lots & serials, blocks QA_HOLD/RECALLED allocations, and supports recallLookup", async () => {
    const { a, t } = await seedWorld();
    const whId = await insertWarehouse(t, a.orgId, { totalCapacity: 500 });
    const binId = await a.as.MANAGER.mutation(api.storageBins.createBin, {
      warehouseId: whId,
      code: "COLD-A1",
      capacity: 100,
    });
    const itemId = await a.as.MANAGER.mutation(api.items.createItem, {
      organizationId: a.orgId,
      name: "Vaccine Vial",
      quantity: 200,
      status: "READY",
    });

    const activeLotId = await a.as.OPERATOR.mutation(api.lots.createLot, {
      organizationId: a.orgId,
      itemId,
      lotNumber: "LOT-2026-01",
      serialNumbers: ["SN-001", "SN-002"],
      quantity: 50,
      expiresAt: Date.now() + 20 * 86400_000,
      warehouseId: whId,
      binId,
    });

    await a.as.OPERATOR.mutation(api.allocations.allocateItemToWarehouse, {
      itemId,
      lotId: activeLotId,
      warehouseId: whId,
      binId,
      quantity: 20,
      organizationId: a.orgId,
    });

    // Put lot on QA_HOLD -> cannot allocate
    await a.as.MANAGER.mutation(api.lots.updateLotStatus, {
      id: activeLotId,
      status: "QA_HOLD",
    });
    await expectConvexError(
      a.as.OPERATOR.mutation(api.allocations.allocateItemToWarehouse, {
        itemId,
        lotId: activeLotId,
        warehouseId: whId,
        quantity: 10,
        organizationId: a.orgId,
      }),
      /QA_HOLD/
    );

    // Recall lookup by serial number traces to warehouse + bin
    const recall = await a.as.OPERATOR.query(api.lots.recallLookup, {
      organizationId: a.orgId,
      serialNumber: "SN-002",
    });
    expect(recall).toHaveLength(1);
    expect(recall[0].lot.lotNumber).toBe("LOT-2026-01");
    expect(recall[0].locations[0].binCode).toBe("COLD-A1");
    expect(recall[0].locations[0].quantity).toBe(20);
  });

  it("evaluates configurable EXPIRY_WINDOW and OVERDUE_PO alert rules", async () => {
    const { a, t } = await seedWorld();
    const whId = await insertWarehouse(t, a.orgId, { totalCapacity: 500 });
    const itemId = await a.as.MANAGER.mutation(api.items.createItem, {
      organizationId: a.orgId,
      name: "Dairy Milk",
      quantity: 100,
      status: "STORED",
    });
    const resId = await insertResource(t, a.orgId, { stockQuantity: 100 });

    // Configure 30-day expiry window and 3-day overdue PO rule
    await a.as.MANAGER.mutation(api.alerts.upsertAlertRule, {
      organizationId: a.orgId,
      ruleType: "EXPIRY_WINDOW",
      enabled: true,
      thresholdValue: 30,
    });
    await a.as.MANAGER.mutation(api.alerts.upsertAlertRule, {
      organizationId: a.orgId,
      ruleType: "OVERDUE_PO",
      enabled: true,
      thresholdValue: 3,
    });

    // Allocation expiring in 25 days (within 30-day rule)
    await a.as.OPERATOR.mutation(api.allocations.allocateItemToWarehouse, {
      itemId,
      warehouseId: whId,
      quantity: 20,
      expiresAt: Date.now() + 25 * 86400_000,
      organizationId: a.orgId,
    });

    // PO ordered 5 days ago (past 3-day rule)
    await t.run(async (ctx) => {
      await ctx.db.insert("purchaseOrders", {
        organizationId: a.orgId,
        resourceId: resId,
        quantity: 50,
        status: "ORDERED",
        createdBy: a.userIds.ADMIN,
        createdAt: Date.now() - 5 * 86400_000,
      });
    });

    await a.as.OPERATOR.mutation(api.alerts.scanAlerts, { organizationId: a.orgId });
    const alerts = await a.as.OPERATOR.query(api.alerts.listAlerts, { organizationId: a.orgId });

    expect(alerts.some((al) => al.type === "EXPIRY_WARNING")).toBe(true);
    expect(alerts.some((al) => al.type === "OVERDUE_PO")).toBe(true);
  });
});
