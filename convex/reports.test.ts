import { describe, expect, it } from "vitest";
import { api } from "./_generated/api";
import { insertCrop, insertResource, insertWarehouse, linkResource, seedWorld } from "./test.setup";

async function world() {
  const w = await seedWorld();
  const warehouseId = await insertWarehouse(w.t, w.a.orgId, { totalCapacity: 1000 });
  const cropId = await insertCrop(w.t, w.a.orgId, { quantity: 500 });
  const resourceId = await insertResource(w.t, w.a.orgId, { stockQuantity: 1000 });
  await linkResource(w.t, cropId, resourceId, 1);
  await w.a.as.ADMIN.mutation(api.allocations.allocateCropToWarehouse, { itemId: cropId, warehouseId, quantity: 100, organizationId: w.a.orgId });
  return w;
}

function expectKeys(obj: object, keys: string[]) {
  for (const k of keys) expect(obj, `missing key ${k}`).toHaveProperty(k);
}

// Keys read by frontend/src/pages/ReportsPage.tsx and frontend/src/utils/pdfExport.ts
describe("report shapes used by the frontend", () => {
  it("getWarehouseReport", async () => {
    const w = await world();
    const r = await w.a.as.OPERATOR.query(api.reports.getWarehouseReport, { organizationId: w.a.orgId });
    expectKeys(r.summary, ["totalWarehouses", "activeWarehouses", "totalCapacity", "totalUsed", "avgUtilization", "totalAllocations"]);
    expect(r.warehouses).toHaveLength(1);
    expectKeys(r.warehouses[0], ["warehouseId", "name", "location", "totalCapacity", "usedCapacity", "utilizationPercent", "status", "totalAllocations"]);
    expect(r.warehouses[0].usedCapacity).toBe(100);
  });

  it.each(["crop", "warehouse", "date"] as const)("getAllocationReport groupBy=%s", async (groupBy) => {
    const w = await world();
    const r = await w.a.as.OPERATOR.query(api.reports.getAllocationReport, { organizationId: w.a.orgId, groupBy });
    expectKeys(r.summary, ["totalAllocations", "totalQuantity"]);
    expect(r.groups).toHaveLength(1);
    expectKeys(r.groups[0], ["groupKey", "count", "totalQuantity", "avgQuantity"]);
    expect(r.groups[0].totalQuantity).toBe(100);
  });

  it("getResourceUsageReport", async () => {
    const w = await world();
    const r = await w.a.as.OPERATOR.query(api.reports.getResourceUsageReport, { organizationId: w.a.orgId });
    expectKeys(r.summary, ["totalResources", "totalStock", "totalUsed", "atRiskCount"]);
    expect(r.resources).toHaveLength(1);
    expectKeys(r.resources[0], ["resourceId", "name", "type", "currentStock", "totalUsed", "avgDailyUsage", "daysUntilDepletion"]);
  });

  it("getCropReport", async () => {
    const w = await world();
    const r = await w.a.as.OPERATOR.query(api.reports.getCropReport, { organizationId: w.a.orgId });
    expectKeys(r.summary, ["totalCrops", "totalQuantity", "allocatedCrops", "avgAllocationRate"]);
    expect(r.crops).toHaveLength(1);
    expectKeys(r.crops[0], ["cropId", "name", "status", "totalQuantity", "allocationCount", "allocationRate", "resourceCount"]);
  });

  it("getDashboardSummary", async () => {
    const w = await world();
    const r = await w.a.as.OPERATOR.query(api.reports.getDashboardSummary, { organizationId: w.a.orgId });
    expectKeys(r.summary, ["totalWarehouses", "totalCrops", "totalAllocations", "totalResources", "avgUtilization"]);
    expect(typeof r.summary.avgUtilization).toBe("number");
  });

  it("reports for an empty organization still carry every key", async () => {
    const w = await seedWorld();
    const r = await w.b.as.ADMIN.query(api.reports.getWarehouseReport, { organizationId: w.b.orgId });
    expect(r.warehouses).toEqual([]);
    expectKeys(r.summary, ["totalWarehouses", "avgUtilization"]);
  });
});
