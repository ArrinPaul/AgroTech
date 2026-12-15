import { describe, expect, it } from "vitest";
import { api } from "./_generated/api";
import {
  expectConvexError,
  insertCrop,
  insertResource,
  insertWarehouse,
  linkResource,
  seedWorld,
  snapshot,
} from "./test.setup";

async function setup() {
  const w = await seedWorld();
  const { t, a } = w;
  const warehouseId = await insertWarehouse(t, a.orgId, { totalCapacity: 1000, usedCapacity: 100 });
  const cropId = await insertCrop(t, a.orgId, { quantity: 500 });
  const fertilizer = await insertResource(t, a.orgId, { stockQuantity: 1000, name: "Urea" });
  const pesticide = await insertResource(t, a.orgId, { stockQuantity: 400, name: "Neem", type: "PESTICIDE" });
  await linkResource(t, cropId, fertilizer, 2);
  await linkResource(t, cropId, pesticide, 0.5);
  return { ...w, warehouseId, cropId, fertilizer, pesticide };
}

describe("allocations.allocateItemToWarehouse", () => {
  it("succeeds: raises usage, drops stock, writes allocation, usage history and audit log", async () => {
    const { t, a, warehouseId, cropId, fertilizer, pesticide } = await setup();
    const allocationId = await a.as.OPERATOR.mutation(api.allocations.allocateItemToWarehouse, {
      itemId: cropId, warehouseId, quantity: 100, organizationId: a.orgId,
    });
    const state = await t.run(async (ctx) => ({
      wh: await ctx.db.get(warehouseId),
      fert: await ctx.db.get(fertilizer),
      pest: await ctx.db.get(pesticide),
      alloc: await ctx.db.get(allocationId),
      history: await ctx.db.query("resourceUsageHistory").withIndex("by_allocation", (q) => q.eq("allocationId", allocationId)).collect(),
      audit: await ctx.db.query("auditLogs").withIndex("by_entity", (q) => q.eq("entityType", "allocation").eq("entityId", allocationId)).collect(),
    }));
    expect(state.wh?.usedCapacity).toBe(200);
    expect(state.fert?.stockQuantity).toBe(800);
    expect(state.pest?.stockQuantity).toBe(350);
    expect(state.alloc).toMatchObject({ itemId: cropId, warehouseId, allocatedQuantity: 100, organizationId: a.orgId, createdBy: a.userIds.OPERATOR });
    expect(state.history).toHaveLength(2);
    expect(state.history.map((h) => h.quantityUsed).sort((x, y) => x - y)).toEqual([50, 200]);
    expect(state.audit).toHaveLength(1);
    expect(state.audit[0]).toMatchObject({ action: "ALLOCATION_CREATED", organizationId: a.orgId, performedBy: a.userIds.OPERATOR });
  });

  it("rejects quantity above warehouse free capacity and leaves data unchanged", async () => {
    const { t, a, warehouseId, cropId } = await setup();
    const before = await snapshot(t);
    await expectConvexError(
      a.as.ADMIN.mutation(api.allocations.allocateItemToWarehouse, { itemId: cropId, warehouseId, quantity: 901, organizationId: a.orgId }),
      /Insufficient warehouse capacity/
    );
    expect(await snapshot(t)).toEqual(before);
  });

  it("rejects quantity above the crop's unallocated amount and leaves data unchanged", async () => {
    const { t, a, warehouseId, cropId } = await setup();
    await a.as.ADMIN.mutation(api.allocations.allocateItemToWarehouse, { itemId: cropId, warehouseId, quantity: 450, organizationId: a.orgId });
    const before = await snapshot(t);
    await expectConvexError(
      a.as.ADMIN.mutation(api.allocations.allocateItemToWarehouse, { itemId: cropId, warehouseId, quantity: 51, organizationId: a.orgId }),
      /Not enough/
    );
    expect(await snapshot(t)).toEqual(before);
  });

  it("rejects when a linked resource has insufficient stock and leaves data unchanged", async () => {
    const { t, a, warehouseId, cropId, pesticide } = await setup();
    await t.run(async (ctx) => ctx.db.patch(pesticide, { stockQuantity: 10 }));
    const before = await snapshot(t);
    await expectConvexError(
      a.as.ADMIN.mutation(api.allocations.allocateItemToWarehouse, { itemId: cropId, warehouseId, quantity: 100, organizationId: a.orgId }),
      /Insufficient resources/
    );
    expect(await snapshot(t)).toEqual(before);
  });

  it.each([0, -5, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    "rejects invalid quantity %s and leaves data unchanged",
    async (quantity) => {
      const { t, a, warehouseId, cropId } = await setup();
      const before = await snapshot(t);
      await expectConvexError(
        a.as.ADMIN.mutation(api.allocations.allocateItemToWarehouse, { itemId: cropId, warehouseId, quantity, organizationId: a.orgId }),
        /greater than 0/
      );
      expect(await snapshot(t)).toEqual(before);
    }
  );
});

describe("allocations.deallocate", () => {
  it("restores exact warehouse usage and resource stock to pre-allocation values", async () => {
    const { t, a, warehouseId, cropId, fertilizer, pesticide } = await setup();
    const read = () =>
      t.run(async (ctx) => ({
        used: (await ctx.db.get(warehouseId))?.usedCapacity,
        fert: (await ctx.db.get(fertilizer))?.stockQuantity,
        pest: (await ctx.db.get(pesticide))?.stockQuantity,
      }));
    const pre = await read();
    const allocationId = await a.as.MANAGER.mutation(api.allocations.allocateItemToWarehouse, {
      itemId: cropId, warehouseId, quantity: 137, organizationId: a.orgId,
    });
    expect(await read()).not.toEqual(pre);
    await a.as.OPERATOR.mutation(api.allocations.deallocate, { id: allocationId });
    expect(await read()).toEqual(pre);
    const rest = await t.run(async (ctx) => ({
      alloc: await ctx.db.get(allocationId),
      history: await ctx.db.query("resourceUsageHistory").withIndex("by_allocation", (q) => q.eq("allocationId", allocationId)).collect(),
      audit: await ctx.db.query("auditLogs").collect(),
    }));
    expect(rest.alloc).toBeNull();
    expect(rest.history).toHaveLength(0);
    expect(rest.audit.some((l) => l.action === "ALLOCATION_DELETED" && l.entityId === allocationId)).toBe(true);
  });

  it("enforces bin capacity when allocating to a storage bin", async () => {
    const { a, warehouseId, cropId } = await setup();
    const binId = await a.as.MANAGER.mutation(api.storageBins.createBin, {
      warehouseId,
      code: "B-101",
      capacity: 60,
    });

    await a.as.OPERATOR.mutation(api.allocations.allocateItemToWarehouse, {
      itemId: cropId,
      warehouseId,
      binId,
      quantity: 40,
      organizationId: a.orgId,
    });

    await expectConvexError(
      a.as.OPERATOR.mutation(api.allocations.allocateItemToWarehouse, {
        itemId: cropId,
        warehouseId,
        binId,
        quantity: 25,
        organizationId: a.orgId,
      }),
      /Insufficient capacity in bin B-101/
    );
  });
});
