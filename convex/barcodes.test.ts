import { describe, expect, it } from "vitest";
import { api } from "./_generated/api";
import { seedWorld } from "./test.setup";

describe("barcodes.lookupByBarcode", () => {
  it("resolves items by barcode or SKU, resources by barcode, and lots by lotNumber", async () => {
    const { a } = await seedWorld();

    const itemId = await a.as.MANAGER.mutation(api.items.createItem, {
      organizationId: a.orgId,
      name: "Thermal Sensor",
      quantity: 40,
      sku: "SENS-100",
      barcode: "8901234567890",
    });
    const resId = await a.as.MANAGER.mutation(api.resources.createResource, {
      organizationId: a.orgId,
      name: "Insulated Liner",
      type: "PACKAGING",
      stockQuantity: 100,
      barcode: "8909876543210",
    });
    await a.as.OPERATOR.mutation(api.lots.createLot, {
      organizationId: a.orgId,
      itemId,
      lotNumber: "LOT-SENS-99",
      quantity: 10,
    });

    const byItemBarcode = await a.as.OPERATOR.query(api.barcodes.lookupByBarcode, {
      organizationId: a.orgId,
      code: "8901234567890",
    });
    expect(byItemBarcode?.kind).toBe("item");
    if (byItemBarcode?.kind === "item") expect(byItemBarcode.item._id).toBe(itemId);

    const bySku = await a.as.OPERATOR.query(api.barcodes.lookupByBarcode, {
      organizationId: a.orgId,
      code: "sens-100",
    });
    expect(bySku?.kind).toBe("item");

    const byRes = await a.as.OPERATOR.query(api.barcodes.lookupByBarcode, {
      organizationId: a.orgId,
      code: "8909876543210",
    });
    expect(byRes?.kind).toBe("resource");
    if (byRes?.kind === "resource") expect(byRes.resource._id).toBe(resId);

    const byLot = await a.as.OPERATOR.query(api.barcodes.lookupByBarcode, {
      organizationId: a.orgId,
      code: "LOT-SENS-99",
    });
    expect(byLot?.kind).toBe("lot");

    const missing = await a.as.OPERATOR.query(api.barcodes.lookupByBarcode, {
      organizationId: a.orgId,
      code: "DOES-NOT-EXIST",
    });
    expect(missing).toBeNull();
  });
});
