import { describe, expect, it } from "vitest";
import { api } from "./_generated/api";
import { expectConvexError, insertWarehouse, seedWorld } from "./test.setup";

describe("salesOrders lifecycle, reservations, pick list, and ledger conservation", () => {
  it("runs DRAFT -> RESERVED -> PICKED -> SHIPPED, prevents double-reservation, and updates ledger + capacity", async () => {
    const { a, t } = await seedWorld();
    const whId = await insertWarehouse(t, a.orgId, { totalCapacity: 500 });
    const binId = await a.as.MANAGER.mutation(api.storageBins.createBin, {
      warehouseId: whId,
      code: "A-01",
      capacity: 200,
    });
    const itemId = await a.as.MANAGER.mutation(api.items.createItem, {
      organizationId: a.orgId,
      name: "Widget Pro",
      quantity: 100,
      sku: "WGT-PRO",
      status: "READY",
    });

    await a.as.OPERATOR.mutation(api.allocations.allocateItemToWarehouse, {
      itemId,
      warehouseId: whId,
      binId,
      quantity: 80,
      organizationId: a.orgId,
    });

    // Order 1 for 50 units
    const so1 = await a.as.OPERATOR.mutation(api.salesOrders.createSalesOrder, {
      organizationId: a.orgId,
      orderNumber: "SO-1001",
      customerName: "Acme Corp",
      lines: [{ itemId, warehouseId: whId, binId, quantity: 50 }],
    });
    await a.as.OPERATOR.mutation(api.salesOrders.reserveSalesOrder, { id: so1 });

    // Order 2 for 40 units (only 30 unreserved remain) -> must fail reservation
    const so2 = await a.as.OPERATOR.mutation(api.salesOrders.createSalesOrder, {
      organizationId: a.orgId,
      orderNumber: "SO-1002",
      customerName: "Beta LLC",
      lines: [{ itemId, warehouseId: whId, binId, quantity: 40 }],
    });
    await expectConvexError(
      a.as.OPERATOR.mutation(api.salesOrders.reserveSalesOrder, { id: so2 }),
      /Insufficient available stock/
    );

    // Pick list & pick
    const pickList = await a.as.OPERATOR.query(api.salesOrders.getPickList, { id: so1 });
    expect(pickList).toHaveLength(1);
    expect(pickList[0].binCode).toBe("A-01");
    expect(pickList[0].quantity).toBe(50);

    await a.as.OPERATOR.mutation(api.salesOrders.pickSalesOrder, { id: so1 });
    await a.as.OPERATOR.mutation(api.salesOrders.shipSalesOrder, { id: so1 });

    // Item quantity: 100 - 50 = 50; Warehouse usedCapacity: 80 - 50 = 30
    const item = await a.as.OPERATOR.query(api.items.getItem, { id: itemId });
    const wh = await a.as.OPERATOR.query(api.warehouses.getWarehouse, { id: whId });
    expect(item.quantity).toBe(50);
    expect(wh.usedCapacity).toBe(30);

    // Stock ledger conservation: 100 (IN) - 50 (OUT) = 50
    const movements = await a.as.OPERATOR.query(api.stockMovements.listStockMovements, {
      organizationId: a.orgId,
      entityType: "item",
      entityId: itemId,
    });
    expect(movements.reduce((s, m) => s + m.delta, 0)).toBe(item.quantity);
  });
});
