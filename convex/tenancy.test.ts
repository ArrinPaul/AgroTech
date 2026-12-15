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
import type { AsUser } from "./test.setup";
import type { Id } from "./_generated/dataModel";

async function world() {
  const w = await seedWorld();
  const { t, a } = w;
  const warehouseId = await insertWarehouse(t, a.orgId, { totalCapacity: 1000, usedCapacity: 0 });
  const cropId = await insertCrop(t, a.orgId, { quantity: 500 });
  const resourceId = await insertResource(t, a.orgId, { stockQuantity: 1000 });
  await linkResource(t, cropId, resourceId, 1);
  const allocationId = await a.as.ADMIN.mutation(api.allocations.allocateCropToWarehouse, {
    cropId, warehouseId, quantity: 10, organizationId: a.orgId,
  });
  const alertId = await t.run(async (ctx) =>
    ctx.db.insert("alerts", {
      organizationId: a.orgId, type: "SYSTEM_ALERT", title: "x", message: "y",
      severity: "info", read: false, dismissed: false, createdAt: Date.now(),
    })
  );
  return { ...w, warehouseId, cropId, resourceId, allocationId, alertId };
}

type Ctx = Awaited<ReturnType<typeof world>>;
type Case = [string, (b: AsUser, c: Ctx) => Promise<unknown>];

const cases: Case[] = [
  // warehouses
  ["warehouses.listWarehouses", (b, c) => b.query(api.warehouses.listWarehouses, { organizationId: c.a.orgId })],
  ["warehouses.getWarehouse", (b, c) => b.query(api.warehouses.getWarehouse, { id: c.warehouseId })],
  ["warehouses.createWarehouse", (b, c) => b.mutation(api.warehouses.createWarehouse, { name: "n", location: "l", totalCapacity: 5, organizationId: c.a.orgId })],
  ["warehouses.updateWarehouse", (b, c) => b.mutation(api.warehouses.updateWarehouse, { id: c.warehouseId, name: "hacked" })],
  ["warehouses.deleteWarehouse", (b, c) => b.mutation(api.warehouses.deleteWarehouse, { id: c.warehouseId })],
  ["warehouses.getWarehouseUtilization", (b, c) => b.query(api.warehouses.getWarehouseUtilization, { id: c.warehouseId })],
  ["warehouses.getOrganizationWarehouseUtilization", (b, c) => b.query(api.warehouses.getOrganizationWarehouseUtilization, { organizationId: c.a.orgId })],
  // crops
  ["crops.listCrops", (b, c) => b.query(api.crops.listCrops, { organizationId: c.a.orgId })],
  ["crops.getCrop", (b, c) => b.query(api.crops.getCrop, { id: c.cropId })],
  ["crops.createCrop", (b, c) => b.mutation(api.crops.createCrop, { name: "n", quantity: 1, organizationId: c.a.orgId })],
  ["crops.updateCrop", (b, c) => b.mutation(api.crops.updateCrop, { id: c.cropId, name: "hacked" })],
  ["crops.updateCrop (status only)", (b, c) => b.mutation(api.crops.updateCrop, { id: c.cropId, status: "STORED" })],
  ["crops.updateCropStatus", (b, c) => b.mutation(api.crops.updateCropStatus, { id: c.cropId, status: "STORED" })],
  ["crops.deleteCrop", (b, c) => b.mutation(api.crops.deleteCrop, { id: c.cropId })],
  ["crops.getCropStatusDistribution", (b, c) => b.query(api.crops.getCropStatusDistribution, { organizationId: c.a.orgId })],
  // resources
  ["resources.listResources", (b, c) => b.query(api.resources.listResources, { organizationId: c.a.orgId })],
  ["resources.getResource", (b, c) => b.query(api.resources.getResource, { id: c.resourceId })],
  ["resources.createResource", (b, c) => b.mutation(api.resources.createResource, { name: "n", type: "FERTILIZER", stockQuantity: 1, organizationId: c.a.orgId })],
  ["resources.updateResource", (b, c) => b.mutation(api.resources.updateResource, { id: c.resourceId, name: "hacked" })],
  ["resources.adjustStock", (b, c) => b.mutation(api.resources.adjustStock, { id: c.resourceId, delta: 5 })],
  ["resources.deleteResource", (b, c) => b.mutation(api.resources.deleteResource, { id: c.resourceId })],
  ["resources.linkResourceToCrop", (b, c) => b.mutation(api.resources.linkResourceToCrop, { cropId: c.cropId, resourceId: c.resourceId, requiredQuantity: 9 })],
  ["resources.unlinkResourceFromCrop", (b, c) => b.mutation(api.resources.unlinkResourceFromCrop, { cropId: c.cropId, resourceId: c.resourceId })],
  ["resources.getResourcesForCrop", (b, c) => b.query(api.resources.getResourcesForCrop, { cropId: c.cropId })],
  ["resources.getCropsForResource", (b, c) => b.query(api.resources.getCropsForResource, { resourceId: c.resourceId })],
  ["resources.getResourceStockSummary", (b, c) => b.query(api.resources.getResourceStockSummary, { organizationId: c.a.orgId })],
  ["resources.listCropResources", (b, c) => b.query(api.resources.listCropResources, { organizationId: c.a.orgId })],
  // allocations
  ["allocations.allocateCropToWarehouse", (b, c) => b.mutation(api.allocations.allocateCropToWarehouse, { cropId: c.cropId, warehouseId: c.warehouseId, quantity: 1, organizationId: c.a.orgId })],
  ["allocations.deallocate", (b, c) => b.mutation(api.allocations.deallocate, { id: c.allocationId })],
  ["allocations.listAllocations", (b, c) => b.query(api.allocations.listAllocations, { organizationId: c.a.orgId })],
  ["allocations.getAllocationsForWarehouse", (b, c) => b.query(api.allocations.getAllocationsForWarehouse, { warehouseId: c.warehouseId })],
  ["allocations.getAllocationsForCrop", (b, c) => b.query(api.allocations.getAllocationsForCrop, { cropId: c.cropId })],
  ["allocations.getAllocation", (b, c) => b.query(api.allocations.getAllocation, { id: c.allocationId })],
  ["allocations.getAllocationSummary", (b, c) => b.query(api.allocations.getAllocationSummary, { organizationId: c.a.orgId })],
  // alerts
  ["alerts.listAlerts", (b, c) => b.query(api.alerts.listAlerts, { organizationId: c.a.orgId })],
  ["alerts.getUnreadCount", (b, c) => b.query(api.alerts.getUnreadCount, { organizationId: c.a.orgId })],
  ["alerts.markAsRead", (b, c) => b.mutation(api.alerts.markAsRead, { id: c.alertId })],
  ["alerts.markAllAsRead", (b, c) => b.mutation(api.alerts.markAllAsRead, { organizationId: c.a.orgId })],
  ["alerts.dismissAlert", (b, c) => b.mutation(api.alerts.dismissAlert, { id: c.alertId })],
  ["alerts.deleteAlert", (b, c) => b.mutation(api.alerts.deleteAlert, { id: c.alertId })],
  ["alerts.clearDismissed", (b, c) => b.mutation(api.alerts.clearDismissed, { organizationId: c.a.orgId })],
  ["alerts.scanAlerts", (b, c) => b.mutation(api.alerts.scanAlerts, { organizationId: c.a.orgId })],
  // audit logs
  ["auditLogs.listAuditLogs", (b, c) => b.query(api.auditLogs.listAuditLogs, { organizationId: c.a.orgId })],
  ["auditLogs.getRecentActivity", (b, c) => b.query(api.auditLogs.getRecentActivity, { organizationId: c.a.orgId })],
  // reports
  ["reports.getWarehouseReport", (b, c) => b.query(api.reports.getWarehouseReport, { organizationId: c.a.orgId })],
  ["reports.getAllocationReport", (b, c) => b.query(api.reports.getAllocationReport, { organizationId: c.a.orgId })],
  ["reports.getResourceUsageReport", (b, c) => b.query(api.reports.getResourceUsageReport, { organizationId: c.a.orgId })],
  ["reports.getCropReport", (b, c) => b.query(api.reports.getCropReport, { organizationId: c.a.orgId })],
  ["reports.getDashboardSummary", (b, c) => b.query(api.reports.getDashboardSummary, { organizationId: c.a.orgId })],
];

describe("cross-organization isolation (org B user, org A ids)", () => {
  for (const role of ["ADMIN", "MANAGER", "OPERATOR"] as const) {
    it.each(cases)(`${role} of org B is rejected: %s`, async (_name, run) => {
      const c = await world();
      const before = await snapshot(c.t);
      await expectConvexError(run(c.b.as[role], c));
      expect(await snapshot(c.t)).toEqual(before);
    });
  }

  it("org B cannot allocate org A's warehouse/crop even with its own organizationId", async () => {
    const c = await world();
    const bWarehouse = await insertWarehouse(c.t, c.b.orgId);
    const bCrop = await insertCrop(c.t, c.b.orgId);
    const before = await snapshot(c.t);
    await expectConvexError(
      c.b.as.ADMIN.mutation(api.allocations.allocateCropToWarehouse, { cropId: c.cropId, warehouseId: bWarehouse, quantity: 1, organizationId: c.b.orgId }),
      /Crop not found/
    );
    await expectConvexError(
      c.b.as.ADMIN.mutation(api.allocations.allocateCropToWarehouse, { cropId: bCrop, warehouseId: c.warehouseId, quantity: 1, organizationId: c.b.orgId }),
      /Warehouse not found/
    );
    expect(await snapshot(c.t)).toEqual(before);
  });

  it("org B cannot link org A's resource to its own crop", async () => {
    const c = await world();
    const bCrop = await insertCrop(c.t, c.b.orgId);
    await expectConvexError(
      c.b.as.ADMIN.mutation(api.resources.linkResourceToCrop, { cropId: bCrop, resourceId: c.resourceId, requiredQuantity: 1 }),
      /Resource not found/
    );
  });

  it("id-based audit queries return nothing from another org instead of leaking", async () => {
    const c = await world();
    const byEntity = await c.b.as.ADMIN.query(api.auditLogs.getLogsForEntity, { entityType: "allocation", entityId: c.allocationId });
    expect(byEntity).toEqual([]);
    const byUser = await c.b.as.ADMIN.query(api.auditLogs.getLogsByUser, { userId: c.a.userIds.ADMIN });
    expect(byUser).toEqual([]);
    // sanity: org A itself sees them
    const own = await c.a.as.ADMIN.query(api.auditLogs.getLogsForEntity, { entityType: "allocation", entityId: c.allocationId });
    expect(own.length).toBeGreaterThan(0);
  });

  it("unauthenticated callers are rejected", async () => {
    const c = await world();
    await expectConvexError(c.t.query(api.warehouses.listWarehouses, { organizationId: c.a.orgId }), /Not authenticated/);
  });

  it("a deleted warehouse id reports not found for org members (no throw of non-Convex errors)", async () => {
    const c = await world();
    const id: Id<"warehouses"> = await insertWarehouse(c.t, c.a.orgId);
    await c.t.run(async (ctx) => ctx.db.delete(id));
    await expectConvexError(c.a.as.ADMIN.query(api.warehouses.getWarehouse, { id }), /not found/);
  });
});
