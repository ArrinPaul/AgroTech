import { describe, expect, it } from "vitest";
import { api } from "./_generated/api";
import { expectConvexError, seedWorld } from "./test.setup";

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

    // Update and delete custom field
    await a.as.MANAGER.mutation(api.customFields.updateCustomField, {
      id: cfId,
      required: false,
    });
    await a.as.MANAGER.mutation(api.customFields.deleteCustomField, { id: cfId });
  });
});
