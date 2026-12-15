import { describe, expect, it } from "vitest";
import { api } from "./_generated/api";
import { expectConvexError, seedWorld } from "./test.setup";

describe("bulk CSV imports", () => {
  it("imports valid warehouses, items, and resources and skips invalid rows", async () => {
    const { a } = await seedWorld();

    const whRes = await a.as.MANAGER.mutation(api.imports.bulkImportWarehouses, {
      organizationId: a.orgId,
      rows: [
        { name: "Hub A", location: "North", totalCapacity: 1000 },
        { name: "", location: "South", totalCapacity: 500 }, // invalid name
        { name: "Hub B", location: "East", totalCapacity: -10 }, // invalid capacity
      ],
    });
    expect(whRes.imported).toBe(1);
    expect(whRes.skipped).toBe(2);
    expect(whRes.errors).toHaveLength(2);

    const itemRes = await a.as.ADMIN.mutation(api.imports.bulkImportItems, {
      organizationId: a.orgId,
      rows: [
        { name: "Sensor Module", quantity: 100, status: "INBOUND", sku: "SEN-01", unit: "pcs" },
        { name: "Bad Item", quantity: -5 },
      ],
    });
    expect(itemRes.imported).toBe(1);
    expect(itemRes.skipped).toBe(1);

    const resImport = await a.as.MANAGER.mutation(api.imports.bulkImportResources, {
      organizationId: a.orgId,
      rows: [
        { name: "Cardboard Box", type: "PACKAGING", stockQuantity: 250, unit: "boxes" },
        { name: "", type: "PACKAGING", stockQuantity: 10 },
      ],
    });
    expect(resImport.imported).toBe(1);
    expect(resImport.skipped).toBe(1);
  });

  it("blocks OPERATORs and cross-org users from importing", async () => {
    const { a, b } = await seedWorld();

    await expectConvexError(
      a.as.OPERATOR.mutation(api.imports.bulkImportWarehouses, {
        organizationId: a.orgId,
        rows: [{ name: "X", location: "Y", totalCapacity: 100 }],
      })
    );

    await expectConvexError(
      b.as.ADMIN.mutation(api.imports.bulkImportItems, {
        organizationId: a.orgId,
        rows: [{ name: "X", quantity: 10 }],
      })
    );
  });
});
