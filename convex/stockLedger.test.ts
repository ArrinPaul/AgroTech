import { describe, expect, it } from "vitest";
import { api, internal } from "./_generated/api";
import { expectConvexError, insertCrop, insertWarehouse, seedWorld } from "./test.setup";

describe("stockMovements ledger & conservation", () => {
  it("maintains conservation invariant: sum(delta) === stockQuantity / quantity across lifecycle", async () => {
    const { t, a } = await seedWorld();
    const warehouseId = await insertWarehouse(t, a.orgId, { totalCapacity: 1000 });
    const wh2Id = await insertWarehouse(t, a.orgId, { name: "WH-2", totalCapacity: 1000 });

    const cropId = await a.as.MANAGER.mutation(api.items.createItem, {
      name: "Widget A",
      quantity: 200,
      organizationId: a.orgId,
    });
    const resourceId = await a.as.MANAGER.mutation(api.resources.createResource, {
      name: "Packing Foam",
      type: "OTHER",
      stockQuantity: 100,
      organizationId: a.orgId,
    });

    await a.as.MANAGER.mutation(api.resources.linkResourceToItem, {
      itemId: cropId,
      resourceId,
      requiredQuantity: 2,
    });

    // Purchase order receive (+50)
    const poId = await a.as.MANAGER.mutation(api.purchaseOrders.createPurchaseOrder, {
      organizationId: a.orgId,
      resourceId,
      quantity: 50,
    });
    await a.as.OPERATOR.mutation(api.purchaseOrders.receivePurchaseOrder, { id: poId });

    // Manual adjust (-10)
    await a.as.OPERATOR.mutation(api.resources.adjustStock, { id: resourceId, delta: -10 });

    // Allocate 30 units of crop -> consumes 60 resource
    const allocId = await a.as.OPERATOR.mutation(api.allocations.allocateItemToWarehouse, {
      itemId: cropId,
      warehouseId,
      quantity: 30,
      organizationId: a.orgId,
    });

    // Deallocate -> restores 60 resource
    await a.as.OPERATOR.mutation(api.allocations.deallocate, { id: allocId });

    // Re-allocate 20 and transfer 10 to wh2
    await a.as.OPERATOR.mutation(api.allocations.allocateItemToWarehouse, {
      itemId: cropId,
      warehouseId,
      quantity: 20,
      organizationId: a.orgId,
    });
    const transferId = await a.as.OPERATOR.mutation(api.transfers.createTransfer, {
      itemId: cropId,
      fromWarehouseId: warehouseId,
      toWarehouseId: wh2Id,
      quantity: 10,
      organizationId: a.orgId,
    });
    await a.as.OPERATOR.mutation(api.transfers.receiveTransfer, { id: transferId });

    // Update crop quantity (+50)
    await a.as.MANAGER.mutation(api.items.updateItem, { id: cropId, quantity: 250 });

    const resourceMovements = await a.as.OPERATOR.query(api.stockMovements.listStockMovements, {
      organizationId: a.orgId,
      entityType: "resource",
      entityId: resourceId,
    });
    const cropMovements = await a.as.OPERATOR.query(api.stockMovements.listStockMovements, {
      organizationId: a.orgId,
      entityType: "item",
      entityId: cropId,
    });

    const resource = await a.as.OPERATOR.query(api.resources.getResource, { id: resourceId });
    const crop = await a.as.OPERATOR.query(api.items.getItem, { id: cropId });

    const resDeltaSum = resourceMovements.reduce((s, m) => s + m.delta, 0);
    const cropDeltaSum = cropMovements.reduce((s, m) => s + m.delta, 0);

    // Resource: 100 + 50 - 10 - 60 + 60 - 40 = 100
    expect(resource.stockQuantity).toBe(100);
    expect(resDeltaSum).toBe(resource.stockQuantity);

    // Crop: 200 - 10 (transfer out) + 10 (transfer in) + 50 (update) = 250
    expect(crop.quantity).toBe(250);
    expect(cropDeltaSum).toBe(crop.quantity);
  });

  it("reconciles drifted warehouse usedCapacity against allocations", async () => {
    const { t, a } = await seedWorld();
    const warehouseId = await insertWarehouse(t, a.orgId, { totalCapacity: 500, usedCapacity: 999 });
    const cropId = await insertCrop(t, a.orgId, { quantity: 300 });

    // Insert allocation directly without updating warehouse counter (simulating drift)
    await t.run(async (ctx) => {
      await ctx.db.insert("allocations", {
        itemId: cropId,
        warehouseId,
        allocatedQuantity: 75,
        createdBy: a.userIds.ADMIN,
        organizationId: a.orgId,
        createdAt: Date.now(),
      });
    });

    // Non-admin cannot run org reconcile
    await expectConvexError(
      a.as.MANAGER.mutation(api.warehouses.reconcileOrgCapacity, { organizationId: a.orgId }),
      /Permission denied/
    );

    // Internal cron reconcile repairs it
    const cronRes = await t.mutation(internal.warehouses.reconcileWarehouseCapacity, {});
    expect(cronRes.corrected).toBe(1);

    const whAfter = await a.as.OPERATOR.query(api.warehouses.getWarehouse, { id: warehouseId });
    expect(whAfter.usedCapacity).toBe(75);

    // Drift again and repair via admin mutation (writes audit log)
    await t.run(async (ctx) => {
      await ctx.db.patch(warehouseId, { usedCapacity: 12 });
    });
    const orgRes = await a.as.ADMIN.mutation(api.warehouses.reconcileOrgCapacity, {
      organizationId: a.orgId,
    });
    expect(orgRes[0].corrected).toBe(true);
    expect(orgRes[0].reconciledUsed).toBe(75);
  });
});
