import { describe, expect, it } from "vitest";
import { api } from "./_generated/api";
import { expectConvexError, insertCrop, insertResource, insertWarehouse, linkResource, seedWorld, snapshot } from "./test.setup";
import type { AsUser } from "./test.setup";

async function world() {
  const w = await seedWorld();
  const warehouseId = await insertWarehouse(w.t, w.a.orgId);
  const cropId = await insertCrop(w.t, w.a.orgId);
  const resourceId = await insertResource(w.t, w.a.orgId);
  return { ...w, warehouseId, cropId, resourceId };
}
type W = Awaited<ReturnType<typeof world>>;

// ALL_ROLES may read; MANAGE_ROLES (ADMIN, MANAGER) may create/update/delete master data.
const manageOps: [string, (u: AsUser, w: W) => Promise<unknown>][] = [
  ["createWarehouse", (u, w) => u.mutation(api.warehouses.createWarehouse, { name: "N", location: "L", totalCapacity: 10, organizationId: w.a.orgId })],
  ["updateWarehouse", (u, w) => u.mutation(api.warehouses.updateWarehouse, { id: w.warehouseId, name: "N2" })],
  ["deleteWarehouse", (u, w) => u.mutation(api.warehouses.deleteWarehouse, { id: w.warehouseId })],
  ["createItem", (u, w) => u.mutation(api.items.createItem, { name: "N", quantity: 5, organizationId: w.a.orgId })],
  ["updateItem (name)", (u, w) => u.mutation(api.items.updateItem, { id: w.cropId, name: "N2" })],
  ["updateItem (quantity)", (u, w) => u.mutation(api.items.updateItem, { id: w.cropId, quantity: 600 })],
  ["deleteItem", (u, w) => u.mutation(api.items.deleteItem, { id: w.cropId })],
  ["createResource", (u, w) => u.mutation(api.resources.createResource, { name: "N", type: "PESTICIDE", stockQuantity: 5, organizationId: w.a.orgId })],
  ["updateResource", (u, w) => u.mutation(api.resources.updateResource, { id: w.resourceId, name: "N2" })],
  ["deleteResource", (u, w) => u.mutation(api.resources.deleteResource, { id: w.resourceId })],
  ["linkResourceToItem", (u, w) => u.mutation(api.resources.linkResourceToItem, { itemId: w.cropId, resourceId: w.resourceId, requiredQuantity: 1 })],
  ["unlinkResourceFromItem", (u, w) => u.mutation(api.resources.unlinkResourceFromItem, { itemId: w.cropId, resourceId: w.resourceId })],
];

describe("OPERATOR role", () => {
  it.each(manageOps)("is rejected on %s and data is unchanged", async (_n, run) => {
    const w = await world();
    const before = await snapshot(w.t);
    await expectConvexError(run(w.a.as.OPERATOR, w), /Permission denied/);
    expect(await snapshot(w.t)).toEqual(before);
  });

  it.each(["ADMIN", "MANAGER"] as const)("%s is allowed every manage operation", async (role) => {
    for (const [name, run] of manageOps) {
      const w = await world();
      await expect(run(w.a.as[role], w), name).resolves.toBeDefined();
    }
  });

  it("may read lists and single documents", async () => {
    const w = await world();
    const o = w.a.as.OPERATOR;
    expect(await o.query(api.warehouses.listWarehouses, { organizationId: w.a.orgId })).toHaveLength(1);
    expect(await o.query(api.items.listItems, { organizationId: w.a.orgId })).toHaveLength(1);
    expect(await o.query(api.resources.listResources, { organizationId: w.a.orgId })).toHaveLength(1);
    expect((await o.query(api.warehouses.getWarehouse, { id: w.warehouseId }))._id).toBe(w.warehouseId);
    expect((await o.query(api.items.getItem, { id: w.cropId }))._id).toBe(w.cropId);
    expect((await o.query(api.resources.getResource, { id: w.resourceId }))._id).toBe(w.resourceId);
    await o.query(api.reports.getDashboardSummary, { organizationId: w.a.orgId });
    await o.query(api.auditLogs.listAuditLogs, { organizationId: w.a.orgId });
    await o.query(api.alerts.listAlerts, { organizationId: w.a.orgId });
  });

  it("may call updateItemStatus and a status-only updateItem", async () => {
    const w = await world();
    await w.a.as.OPERATOR.mutation(api.items.updateItemStatus, { id: w.cropId, status: "GROWING" });
    expect((await w.a.as.OPERATOR.query(api.items.getItem, { id: w.cropId })).status).toBe("GROWING");
    await w.a.as.OPERATOR.mutation(api.items.updateItem, { id: w.cropId, status: "HARVESTED" });
    expect((await w.a.as.OPERATOR.query(api.items.getItem, { id: w.cropId })).status).toBe("HARVESTED");
  });

  it("may allocate, deallocate and adjust stock (ALL_ROLES)", async () => {
    const w = await world();
    await linkResource(w.t, w.cropId, w.resourceId, 1);
    const id = await w.a.as.OPERATOR.mutation(api.allocations.allocateCropToWarehouse, {
      itemId: w.cropId, warehouseId: w.warehouseId, quantity: 5, organizationId: w.a.orgId,
    });
    await w.a.as.OPERATOR.mutation(api.resources.adjustStock, { id: w.resourceId, delta: 3 });
    await w.a.as.OPERATOR.mutation(api.allocations.deallocate, { id });
  });
});
