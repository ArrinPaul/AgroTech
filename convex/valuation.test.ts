import { describe, expect, it } from "vitest";
import { api } from "./_generated/api";
import { seedWorld } from "./test.setup";

describe("reports.getValuationReport (FIFO, FEFO, WEIGHTED_AVG)", () => {
  it("computes distinct FIFO and WEIGHTED_AVG valuations from PO receipt cost layers", async () => {
    const { a } = await seedWorld();
    const supplierId = await a.as.MANAGER.mutation(api.suppliers.createSupplier, {
      organizationId: a.orgId,
      name: "Cost Supplier",
    });

    const resId = await a.as.MANAGER.mutation(api.resources.createResource, {
      organizationId: a.orgId,
      name: "Resin Pellets",
      type: "RAW_MATERIAL",
      stockQuantity: 0,
      unitCost: 2,
      supplierId,
    });

    // Receipt 1: 10 units @ $2.00
    const po1 = await a.as.MANAGER.mutation(api.purchaseOrders.createPurchaseOrder, {
      organizationId: a.orgId,
      resourceId: resId,
      supplierId,
      quantity: 10,
      unitCost: 2,
    });
    await a.as.OPERATOR.mutation(api.purchaseOrders.receivePurchaseOrder, { id: po1 });

    // Receipt 2: 10 units @ $4.00
    const po2 = await a.as.MANAGER.mutation(api.purchaseOrders.createPurchaseOrder, {
      organizationId: a.orgId,
      resourceId: resId,
      supplierId,
      quantity: 10,
      unitCost: 4,
    });
    await a.as.OPERATOR.mutation(api.purchaseOrders.receivePurchaseOrder, { id: po2 });

    // Consume 10 units -> 10 units remain on hand
    await a.as.OPERATOR.mutation(api.resources.adjustStock, { id: resId, delta: -10 });

    // FIFO: oldest 10 ($2) were consumed, so remaining 10 are valued at $4 -> $40
    const fifo = await a.as.OPERATOR.query(api.reports.getValuationReport, {
      organizationId: a.orgId,
      method: "FIFO",
    });
    expect(fifo.method).toBe("FIFO");
    expect(fifo.totalResourcesValue).toBe(40);

    // WEIGHTED_AVG: (10*2 + 10*4) / 20 = $3/unit -> 10 * $3 = $30
    const wavg = await a.as.OPERATOR.query(api.reports.getValuationReport, {
      organizationId: a.orgId,
      method: "WEIGHTED_AVG",
    });
    expect(wavg.totalResourcesValue).toBe(30);

    // Org default valuationMethod is respected when method arg omitted
    await a.as.ADMIN.mutation(api.organizations.updateOrganization, {
      id: a.orgId,
      valuationMethod: "WEIGHTED_AVG",
    });
    const orgDefault = await a.as.OPERATOR.query(api.reports.getValuationReport, {
      organizationId: a.orgId,
    });
    expect(orgDefault.method).toBe("WEIGHTED_AVG");
    expect(orgDefault.totalResourcesValue).toBe(30);
  });
});
