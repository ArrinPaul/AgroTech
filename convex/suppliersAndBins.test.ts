import { describe, expect, it } from "vitest";
import { api } from "./_generated/api";
import { expectConvexError, insertWarehouse, seedWorld } from "./test.setup";

describe("suppliers and storage bins", () => {
  it("creates and lists suppliers per organization and enforces roles", async () => {
    const { a, b } = await seedWorld();

    const supId = await a.as.MANAGER.mutation(api.suppliers.createSupplier, {
      name: "Apex Packaging Co",
      contactEmail: "orders@apex.example",
      leadTimeDays: 5,
      organizationId: a.orgId,
    });

    const listA = await a.as.OPERATOR.query(api.suppliers.listSuppliers, { organizationId: a.orgId });
    expect(listA).toHaveLength(1);
    expect(listA[0].name).toBe("Apex Packaging Co");

    await expectConvexError(
      a.as.OPERATOR.mutation(api.suppliers.createSupplier, {
        name: "Unauthorized",
        organizationId: a.orgId,
      })
    );

    await expectConvexError(
      b.as.ADMIN.query(api.suppliers.listSuppliers, { organizationId: a.orgId })
    );

    await a.as.ADMIN.mutation(api.suppliers.deleteSupplier, { id: supId });
    const afterDel = await a.as.OPERATOR.query(api.suppliers.listSuppliers, { organizationId: a.orgId });
    expect(afterDel).toHaveLength(0);
  });

  it("creates and lists storage bins inside a warehouse with tenant isolation", async () => {
    const { t, a, b } = await seedWorld();
    const whId = await insertWarehouse(t, a.orgId, { name: "Main Depot", totalCapacity: 1000 });

    const binId = await a.as.MANAGER.mutation(api.storageBins.createBin, {
      warehouseId: whId,
      code: "A-01-R2",
      zone: "Cold Zone",
      capacity: 200,
    });

    const bins = await a.as.OPERATOR.query(api.storageBins.listBinsByWarehouse, { warehouseId: whId });
    expect(bins).toHaveLength(1);
    expect(bins[0].code).toBe("A-01-R2");
    expect(bins[0].zone).toBe("Cold Zone");

    await expectConvexError(
      b.as.ADMIN.query(api.storageBins.listBinsByWarehouse, { warehouseId: whId })
    );

    await a.as.MANAGER.mutation(api.storageBins.deleteBin, { id: binId });
    const after = await a.as.OPERATOR.query(api.storageBins.listBinsByWarehouse, { warehouseId: whId });
    expect(after).toHaveLength(0);
  });

  it("enforces bin capacity on allocations (partial, full, overflow) and transfers into full bin", async () => {
    const { t, a } = await seedWorld();
    const wh1 = await insertWarehouse(t, a.orgId, { name: "WH-1", totalCapacity: 1000 });
    const wh2 = await insertWarehouse(t, a.orgId, { name: "WH-2", totalCapacity: 1000 });

    const bin1 = await a.as.MANAGER.mutation(api.storageBins.createBin, {
      warehouseId: wh1,
      code: "B-100",
      capacity: 100,
    });
    const bin2 = await a.as.MANAGER.mutation(api.storageBins.createBin, {
      warehouseId: wh2,
      code: "B-50",
      capacity: 50,
    });

    const itemId = await a.as.MANAGER.mutation(api.items.createItem, {
      organizationId: a.orgId,
      name: "Grain Sacks",
      quantity: 500,
    });

    // Partial fit (60 into 100)
    await a.as.OPERATOR.mutation(api.allocations.allocateItemToWarehouse, {
      organizationId: a.orgId,
      itemId,
      warehouseId: wh1,
      binId: bin1,
      quantity: 60,
    });

    // Exact remaining fit (40 into 40 remaining -> full bin)
    await a.as.OPERATOR.mutation(api.allocations.allocateItemToWarehouse, {
      organizationId: a.orgId,
      itemId,
      warehouseId: wh1,
      binId: bin1,
      quantity: 40,
    });

    // Overflow on full bin -> rejected
    await expectConvexError(
      a.as.OPERATOR.mutation(api.allocations.allocateItemToWarehouse, {
        organizationId: a.orgId,
        itemId,
        warehouseId: wh1,
        binId: bin1,
        quantity: 1,
      }),
      /Insufficient capacity in bin B-100/
    );

    // Fill bin2 to capacity (50), then attempt transfer into full bin2 -> rejected
    await a.as.OPERATOR.mutation(api.allocations.allocateItemToWarehouse, {
      organizationId: a.orgId,
      itemId,
      warehouseId: wh2,
      binId: bin2,
      quantity: 50,
    });
    await expectConvexError(
      a.as.OPERATOR.mutation(api.transfers.createTransfer, {
        organizationId: a.orgId,
        itemId,
        fromWarehouseId: wh1,
        toWarehouseId: wh2,
        toBinId: bin2,
        quantity: 10,
      }),
      /Insufficient capacity in bin B-50/
    );
  });
});
