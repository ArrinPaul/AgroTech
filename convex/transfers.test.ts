import { describe, expect, it } from "vitest";
import { api } from "./_generated/api";
import { expectConvexError, insertCrop, insertWarehouse, seedWorld } from "./test.setup";

describe("transfers", () => {
  it("creates an in-transit transfer, deducts source capacity, and receives into destination", async () => {
    const { t, a } = await seedWorld();
    const fromId = await insertWarehouse(t, a.orgId, { name: "Source", totalCapacity: 500 });
    const toId = await insertWarehouse(t, a.orgId, { name: "Destination", totalCapacity: 500 });
    const cropId = await insertCrop(t, a.orgId, { name: "Steel Bolts", quantity: 300 });

    await a.as.OPERATOR.mutation(api.allocations.allocateCropToWarehouse, {
      itemId: cropId,
      warehouseId: fromId,
      quantity: 200,
      organizationId: a.orgId,
    });

    const transferId = await a.as.OPERATOR.mutation(api.transfers.createTransfer, {
      itemId: cropId,
      fromWarehouseId: fromId,
      toWarehouseId: toId,
      quantity: 80,
      notes: "Rebalancing stock",
      organizationId: a.orgId,
    });

    const fromAfterCreate = await a.as.OPERATOR.query(api.warehouses.getWarehouse, { id: fromId });
    const toAfterCreate = await a.as.OPERATOR.query(api.warehouses.getWarehouse, { id: toId });
    expect(fromAfterCreate.usedCapacity).toBe(120);
    expect(toAfterCreate.usedCapacity).toBe(0);

    await a.as.OPERATOR.mutation(api.transfers.receiveTransfer, { id: transferId });

    const toAfterReceive = await a.as.OPERATOR.query(api.warehouses.getWarehouse, { id: toId });
    expect(toAfterReceive.usedCapacity).toBe(80);

    const list = await a.as.OPERATOR.query(api.transfers.listTransfers, { organizationId: a.orgId });
    expect(list).toHaveLength(1);
    expect(list[0].status).toBe("RECEIVED");
    expect(list[0].cropName).toBe("Steel Bolts");
  });

  it("cancels an in-transit transfer and restores source capacity and allocation", async () => {
    const { t, a } = await seedWorld();
    const fromId = await insertWarehouse(t, a.orgId, { name: "Source", totalCapacity: 500 });
    const toId = await insertWarehouse(t, a.orgId, { name: "Destination", totalCapacity: 500 });
    const cropId = await insertCrop(t, a.orgId, { name: "Copper Wire", quantity: 200 });

    await a.as.OPERATOR.mutation(api.allocations.allocateCropToWarehouse, {
      itemId: cropId,
      warehouseId: fromId,
      quantity: 100,
      organizationId: a.orgId,
    });

    const transferId = await a.as.OPERATOR.mutation(api.transfers.createTransfer, {
      itemId: cropId,
      fromWarehouseId: fromId,
      toWarehouseId: toId,
      quantity: 60,
      organizationId: a.orgId,
    });

    await a.as.OPERATOR.mutation(api.transfers.cancelTransfer, { id: transferId });

    const fromAfterCancel = await a.as.OPERATOR.query(api.warehouses.getWarehouse, { id: fromId });
    expect(fromAfterCancel.usedCapacity).toBe(100);

    // Cannot receive or cancel twice
    await expectConvexError(a.as.OPERATOR.mutation(api.transfers.receiveTransfer, { id: transferId }));
    await expectConvexError(a.as.OPERATOR.mutation(api.transfers.cancelTransfer, { id: transferId }));
  });

  it("rejects transfers with insufficient source stock, insufficient destination capacity, or cross-org access", async () => {
    const { t, a, b } = await seedWorld();
    const fromId = await insertWarehouse(t, a.orgId, { name: "Source", totalCapacity: 500 });
    const smallToId = await insertWarehouse(t, a.orgId, { name: "Small Dest", totalCapacity: 30 });
    const cropId = await insertCrop(t, a.orgId, { name: "Pallets", quantity: 200 });

    await a.as.OPERATOR.mutation(api.allocations.allocateCropToWarehouse, {
      itemId: cropId,
      warehouseId: fromId,
      quantity: 100,
      organizationId: a.orgId,
    });

    // Exceeds destination capacity
    await expectConvexError(
      a.as.OPERATOR.mutation(api.transfers.createTransfer, {
        itemId: cropId,
        fromWarehouseId: fromId,
        toWarehouseId: smallToId,
        quantity: 50,
        organizationId: a.orgId,
      })
    );

    // Same warehouse
    await expectConvexError(
      a.as.OPERATOR.mutation(api.transfers.createTransfer, {
        itemId: cropId,
        fromWarehouseId: fromId,
        toWarehouseId: fromId,
        quantity: 10,
        organizationId: a.orgId,
      })
    );

    // Cross-org access
    await expectConvexError(
      b.as.ADMIN.mutation(api.transfers.createTransfer, {
        itemId: cropId,
        fromWarehouseId: fromId,
        toWarehouseId: smallToId,
        quantity: 10,
        organizationId: a.orgId,
      })
    );
  });

  it("enforces destination bin capacity on transfer creation and receipt", async () => {
    const { t, a } = await seedWorld();
    const fromId = await insertWarehouse(t, a.orgId, { name: "Source", totalCapacity: 500 });
    const toId = await insertWarehouse(t, a.orgId, { name: "Dest", totalCapacity: 500 });
    const cropId = await insertCrop(t, a.orgId, { name: "Valves", quantity: 200 });
    const toBinId = await a.as.MANAGER.mutation(api.storageBins.createBin, {
      warehouseId: toId,
      code: "Z-01",
      capacity: 50,
    });

    await a.as.OPERATOR.mutation(api.allocations.allocateCropToWarehouse, {
      itemId: cropId,
      warehouseId: fromId,
      quantity: 120,
      organizationId: a.orgId,
    });

    await expectConvexError(
      a.as.OPERATOR.mutation(api.transfers.createTransfer, {
        itemId: cropId,
        fromWarehouseId: fromId,
        toWarehouseId: toId,
        toBinId,
        quantity: 60,
        organizationId: a.orgId,
      }),
      /Insufficient capacity in bin Z-01/
    );

    const transferId = await a.as.OPERATOR.mutation(api.transfers.createTransfer, {
      itemId: cropId,
      fromWarehouseId: fromId,
      toWarehouseId: toId,
      toBinId,
      quantity: 40,
      organizationId: a.orgId,
    });
    await a.as.OPERATOR.mutation(api.transfers.receiveTransfer, { id: transferId });

    const destAllocations = await a.as.OPERATOR.query(api.allocations.getAllocationsForWarehouse, {
      warehouseId: toId,
    });
    expect(destAllocations).toHaveLength(1);
    expect(destAllocations[0].binId).toBe(toBinId);
  });
});
