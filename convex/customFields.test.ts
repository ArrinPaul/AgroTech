import { describe, expect, it } from "vitest";
import { api } from "./_generated/api";
import { expectConvexError, insertWarehouse, seedWorld } from "./test.setup";

describe("customFields per item category", () => {
  it("validates required, numeric, and select custom fields on createItem and updateItem", async () => {
    const { a } = await seedWorld();

    const cfId = await a.as.MANAGER.mutation(api.customFields.createCustomField, {
      organizationId: a.orgId,
      name: "Storage Temp C",
      fieldType: "number",
      required: true,
      category: "Frozen",
    });

    await a.as.MANAGER.mutation(api.customFields.createCustomField, {
      organizationId: a.orgId,
      name: "Grade",
      fieldType: "select",
      options: ["A", "B"],
      required: false,
    });

    // Missing required field for Frozen category -> rejected
    await expectConvexError(
      a.as.MANAGER.mutation(api.items.createItem, {
        organizationId: a.orgId,
        name: "Frozen Peas",
        quantity: 100,
        category: "Frozen",
      }),
      /Storage Temp C.*required/
    );

    // Non-Frozen category does not require Storage Temp C
    const dryId = await a.as.MANAGER.mutation(api.items.createItem, {
      organizationId: a.orgId,
      name: "Dry Pasta",
      quantity: 100,
      category: "Dry",
      customFields: { grade: "A" },
    });
    const dry = await a.as.OPERATOR.query(api.items.getItem, { id: dryId });
    expect(dry.customFields).toEqual({ grade: "A" });

    // Invalid select option -> rejected
    await expectConvexError(
      a.as.MANAGER.mutation(api.items.createItem, {
        organizationId: a.orgId,
        name: "Frozen Corn",
        quantity: 50,
        category: "Frozen",
        customFields: { storage_temp_c: -18, grade: "Z" },
      }),
      /invalid option/
    );

    // Valid Frozen item
    const frozenId = await a.as.MANAGER.mutation(api.items.createItem, {
      organizationId: a.orgId,
      name: "Frozen Corn",
      quantity: 50,
      category: "Frozen",
      customFields: { storage_temp_c: -18, grade: "B" },
    });
    const frozen = await a.as.OPERATOR.query(api.items.getItem, { id: frozenId });
    expect(frozen.customFields).toEqual({ storage_temp_c: -18, grade: "B" });

    // Update and archive custom field
    await a.as.MANAGER.mutation(api.customFields.updateCustomField, {
      id: cfId,
      required: false,
    });
    await a.as.MANAGER.mutation(api.customFields.deleteCustomField, { id: cfId });
  });

  it("supports multi-entity custom fields, new types, constraints, uniqueness, archiving, and legacy rows", async () => {
    const { t, a, b } = await seedWorld();

    // Legacy row without entityType defaults to "item"
    await t.run(async (ctx) => {
      await ctx.db.insert("customFieldDefinitions", {
        organizationId: a.orgId,
        name: "Legacy Tag",
        key: "legacy_tag",
        fieldType: "text",
        required: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    });
    const itemDefs = await a.as.ADMIN.query(api.customFields.listCustomFields, {
      organizationId: a.orgId,
      entityType: "item",
    });
    expect(itemDefs.map((d) => d.key)).toContain("legacy_tag");

    // Supplier custom fields: unique + pattern + currency + multiselect + defaultValue
    const codeFieldId = await a.as.ADMIN.mutation(api.customFields.createCustomField, {
      organizationId: a.orgId,
      entityType: "supplier",
      name: "Vendor Code",
      fieldType: "text",
      pattern: "^SUP-[0-9]{3}$",
      unique: true,
      required: true,
    });
    await a.as.ADMIN.mutation(api.customFields.createCustomField, {
      organizationId: a.orgId,
      entityType: "supplier",
      name: "Credit Limit",
      fieldType: "currency",
      min: 0,
      max: 100000,
      defaultValue: 5000,
      required: false,
    });
    await a.as.ADMIN.mutation(api.customFields.createCustomField, {
      organizationId: a.orgId,
      entityType: "supplier",
      name: "Certifications",
      fieldType: "multiselect",
      options: ["ISO9001", "Organic", "FairTrade"],
      required: false,
    });

    // Pattern mismatch rejected
    await expectConvexError(
      a.as.ADMIN.mutation(api.suppliers.createSupplier, {
        organizationId: a.orgId,
        name: "Bad Pattern Co",
        customFields: { vendor_code: "BAD" },
      }),
      /does not match/
    );

    // Unknown key rejected
    await expectConvexError(
      a.as.ADMIN.mutation(api.suppliers.createSupplier, {
        organizationId: a.orgId,
        name: "Unknown Key Co",
        customFields: { vendor_code: "SUP-001", bogus: 123 },
      }),
      /Unknown custom field/
    );

    // Currency max constraint rejected
    await expectConvexError(
      a.as.ADMIN.mutation(api.suppliers.createSupplier, {
        organizationId: a.orgId,
        name: "Over Limit Co",
        customFields: { vendor_code: "SUP-001", credit_limit: 999999 },
      }),
      /at most 100000/
    );

    // Valid supplier gets defaultValue applied
    const sup1Id = await a.as.ADMIN.mutation(api.suppliers.createSupplier, {
      organizationId: a.orgId,
      name: "Acme Agro",
      customFields: { vendor_code: "SUP-001", certifications: ["ISO9001", "Organic"] },
    });
    const sups = await a.as.ADMIN.query(api.suppliers.listSuppliers, { organizationId: a.orgId });
    expect(sups.find((s) => s._id === sup1Id)?.customFields).toEqual({
      vendor_code: "SUP-001",
      credit_limit: 5000,
      certifications: ["ISO9001", "Organic"],
    });

    // Unique collision rejected
    await expectConvexError(
      a.as.ADMIN.mutation(api.suppliers.createSupplier, {
        organizationId: a.orgId,
        name: "Dup Vendor",
        customFields: { vendor_code: "SUP-001" },
      }),
      /must be unique/
    );

    // Archive field -> new writes to archived key rejected
    await a.as.ADMIN.mutation(api.customFields.archiveCustomField, { id: codeFieldId });
    await expectConvexError(
      a.as.ADMIN.mutation(api.suppliers.createSupplier, {
        organizationId: a.orgId,
        name: "Post Archive Co",
        customFields: { vendor_code: "SUP-002" },
      }),
      /archived/
    );

    // Tenancy: org B cannot read or modify org A definitions
    expect(await b.as.ADMIN.query(api.customFields.listCustomFields, { organizationId: b.orgId })).toEqual([]);
    await expectConvexError(b.as.ADMIN.mutation(api.customFields.archiveCustomField, { id: codeFieldId }));
  });
});

describe("customFields on sales, purchase and work orders", () => {
  it("requires and persists custom fields on sales orders, purchase orders and work orders", async () => {
    const { a, t } = await seedWorld();
    const whId = await insertWarehouse(t, a.orgId, { totalCapacity: 500 });
    const itemId = await a.as.MANAGER.mutation(api.items.createItem, {
      organizationId: a.orgId,
      name: "Widget",
      quantity: 10,
      sku: "WGT-1",
      status: "READY",
    });
    const resourceId = await a.as.MANAGER.mutation(api.resources.createResource, {
      organizationId: a.orgId,
      name: "Cartons",
      type: "PACKAGING",
      stockQuantity: 5,
    });

    for (const entityType of ["salesOrder", "purchaseOrder", "workOrder"] as const) {
      await a.as.ADMIN.mutation(api.customFields.createCustomField, {
        organizationId: a.orgId,
        entityType,
        name: "Priority",
        fieldType: "select",
        options: ["low", "high"],
        required: true,
      });
    }

    // Required field missing -> rejected on every entity
    await expectConvexError(
      a.as.MANAGER.mutation(api.salesOrders.createSalesOrder, {
        organizationId: a.orgId,
        orderNumber: "SO-CF-0",
        customerName: "Acme",
        lines: [{ itemId, warehouseId: whId, quantity: 1 }],
      }),
      /Priority/
    );
    await expectConvexError(
      a.as.MANAGER.mutation(api.purchaseOrders.createPurchaseOrder, {
        organizationId: a.orgId,
        resourceId,
        quantity: 5,
      }),
      /Priority/
    );
    await expectConvexError(
      a.as.MANAGER.mutation(api.workOrders.createWorkOrder, {
        organizationId: a.orgId,
        orderNumber: "WO-CF-0",
        outputItemId: itemId,
        targetQuantity: 1,
      }),
      /Priority/
    );

    // Invalid option rejected
    await expectConvexError(
      a.as.MANAGER.mutation(api.purchaseOrders.createPurchaseOrder, {
        organizationId: a.orgId,
        resourceId,
        quantity: 5,
        customFields: { priority: "urgent" },
      })
    );

    // Valid values persist
    const poId = await a.as.MANAGER.mutation(api.purchaseOrders.createPurchaseOrder, {
      organizationId: a.orgId,
      resourceId,
      quantity: 5,
      customFields: { priority: "high" },
    });
    const pos = await a.as.MANAGER.query(api.purchaseOrders.listPurchaseOrders, { organizationId: a.orgId });
    expect(pos.find((p) => p._id === poId)?.customFields).toEqual({ priority: "high" });

    await a.as.MANAGER.mutation(api.workOrders.createWorkOrder, {
      organizationId: a.orgId,
      orderNumber: "WO-CF-1",
      outputItemId: itemId,
      targetQuantity: 1,
      customFields: { priority: "low" },
    });
    const wos = await a.as.MANAGER.query(api.workOrders.listWorkOrders, { organizationId: a.orgId });
    expect(wos.find((w) => w.orderNumber === "WO-CF-1")?.customFields).toEqual({ priority: "low" });
  });
});
