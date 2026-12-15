import { describe, expect, it } from "vitest";
import { api, internal } from "./_generated/api";
import { insertCrop, insertResource, insertWarehouse, linkResource, seedWorld } from "./test.setup";

describe("migrations.migrateCropsToItems & items API", () => {
  it("migrates legacy crops, cropResources, allocations, transfers, and stockMovements idempotently", async () => {
    const { t, a } = await seedWorld();
    const wh1 = await insertWarehouse(t, a.orgId, { totalCapacity: 500 });
    const wh2 = await insertWarehouse(t, a.orgId, { name: "WH2", totalCapacity: 500 });
    const cropId = await insertCrop(t, a.orgId, { name: "Legacy Wheat", quantity: 300 });
    const resourceId = await insertResource(t, a.orgId, { stockQuantity: 500 });
    await linkResource(t, cropId, resourceId, 2);

    const allocId = await a.as.OPERATOR.mutation(api.allocations.allocateCropToWarehouse, {
      cropId,
      warehouseId: wh1,
      quantity: 50,
      organizationId: a.orgId,
    });
    const transferId = await a.as.OPERATOR.mutation(api.transfers.createTransfer, {
      cropId,
      fromWarehouseId: wh1,
      toWarehouseId: wh2,
      quantity: 20,
      organizationId: a.orgId,
    });

    const firstRun = await t.mutation(internal.migrations.migrateCropsToItems, {});
    expect(firstRun.itemsCreated).toBe(1);
    expect(firstRun.linksCreated).toBe(1);
    expect(firstRun.allocationsPatched).toBe(1);
    expect(firstRun.transfersPatched).toBe(1);
    expect(firstRun.usagePatched).toBe(1);
    expect(firstRun.movementsPatched).toBe(1);

    // Second run is a no-op
    const secondRun = await t.mutation(internal.migrations.migrateCropsToItems, {});
    expect(secondRun.itemsCreated).toBe(0);
    expect(secondRun.linksCreated).toBe(0);
    expect(secondRun.allocationsPatched).toBe(0);

    const items = await a.as.OPERATOR.query(api.items.listItems, { organizationId: a.orgId });
    expect(items).toHaveLength(1);
    expect(items[0].name).toBe("Legacy Wheat");

    const alloc = await a.as.OPERATOR.query(api.allocations.getAllocation, { id: allocId });
    expect(alloc?.itemId).toBe(items[0]._id);

    const transfers = await a.as.OPERATOR.query(api.transfers.listTransfers, { organizationId: a.orgId });
    expect(transfers.find((tr) => tr._id === transferId)?.itemId).toBe(items[0]._id);
  });

  it("supports full items lifecycle and resource linking", async () => {
    const { t, a } = await seedWorld();
    const wh = await insertWarehouse(t, a.orgId, { totalCapacity: 500 });
    const itemId = await a.as.MANAGER.mutation(api.items.createItem, {
      name: "Industrial Bolt M8",
      quantity: 200,
      status: "READY",
      sku: "BOLT-M8",
      unit: "pcs",
      organizationId: a.orgId,
    });
    const resourceId = await a.as.MANAGER.mutation(api.resources.createResource, {
      name: "Cardboard Box",
      type: "PACKAGING",
      stockQuantity: 100,
      organizationId: a.orgId,
    });
    await a.as.MANAGER.mutation(api.resources.linkResourceToItem, {
      itemId,
      resourceId,
      requiredQuantity: 1,
    });

    await a.as.OPERATOR.mutation(api.allocations.allocateCropToWarehouse, {
      itemId,
      warehouseId: wh,
      quantity: 25,
      organizationId: a.orgId,
    });

    const resAfter = await a.as.OPERATOR.query(api.resources.getResource, { id: resourceId });
    expect(resAfter.stockQuantity).toBe(75);
  });
});
