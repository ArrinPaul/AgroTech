import { describe, expect, it } from "vitest";
import { api } from "./_generated/api";
import { expectConvexError, seedWorld } from "./test.setup";

describe("itemCategories tree, item variants, and unit conversions", () => {
  it("manages category tree, blocks cycles, and blocks deleting categories in use", async () => {
    const { a } = await seedWorld();
    const rootId = await a.as.MANAGER.mutation(api.itemCategories.createCategory, {
      organizationId: a.orgId,
      name: "Apparel",
    });
    const childId = await a.as.MANAGER.mutation(api.itemCategories.createCategory, {
      organizationId: a.orgId,
      name: "T-Shirts",
      parentId: rootId,
    });

    // Cycle check: setting root's parent to child must fail
    await expectConvexError(
      a.as.MANAGER.mutation(api.itemCategories.updateCategory, {
        id: rootId,
        parentId: childId,
      }),
      /cycle/
    );

    // Cannot delete parent while child exists
    await expectConvexError(
      a.as.MANAGER.mutation(api.itemCategories.deleteCategory, { id: rootId }),
      /child categories/
    );

    const parentItemId = await a.as.MANAGER.mutation(api.items.createItem, {
      organizationId: a.orgId,
      name: "Classic Tee",
      quantity: 0,
      categoryId: childId,
    });
    const variantId = await a.as.MANAGER.mutation(api.items.createItem, {
      organizationId: a.orgId,
      name: "Classic Tee - Blue M",
      quantity: 50,
      categoryId: childId,
      parentItemId,
      variantAttributes: { colour: "Blue", size: "M" },
    });

    const variants = await a.as.OPERATOR.query(api.items.listItemVariants, { parentItemId });
    expect(variants).toHaveLength(1);
    expect(variants[0]._id).toBe(variantId);
    expect(variants[0].variantAttributes).toEqual({ colour: "Blue", size: "M" });

    // Cannot delete category while items reference it
    await expectConvexError(
      a.as.MANAGER.mutation(api.itemCategories.deleteCategory, { id: childId }),
      /assigned to items/
    );
  });

  it("converts quantities between compatible units and rejects incompatible dimensions", async () => {
    const { a } = await seedWorld();
    const kgId = await a.as.MANAGER.mutation(api.units.createUnit, {
      organizationId: a.orgId,
      name: "Kilogram",
      symbol: "kg",
      baseUnitSymbol: "kg",
      conversionFactor: 1,
    });
    const tonneId = await a.as.MANAGER.mutation(api.units.createUnit, {
      organizationId: a.orgId,
      name: "Metric Tonne",
      symbol: "t",
      baseUnitSymbol: "kg",
      conversionFactor: 1000,
    });
    const boxId = await a.as.MANAGER.mutation(api.units.createUnit, {
      organizationId: a.orgId,
      name: "Box",
      symbol: "box",
      baseUnitSymbol: "pcs",
      conversionFactor: 12,
    });

    const conv = await a.as.OPERATOR.query(api.units.convertQuantity, {
      quantity: 2.5,
      fromUnitId: tonneId,
      toUnitId: kgId,
    });
    expect(conv.quantity).toBe(2500);
    expect(conv.toSymbol).toBe("kg");

    await expectConvexError(
      a.as.OPERATOR.query(api.units.convertQuantity, {
        quantity: 1,
        fromUnitId: tonneId,
        toUnitId: boxId,
      }),
      /Incompatible units/
    );

    const itemId = await a.as.MANAGER.mutation(api.items.createItem, {
      organizationId: a.orgId,
      name: "Bulk Sugar",
      quantity: 5000,
      baseUnitId: kgId,
      purchaseUnitId: tonneId,
      salesUnitId: kgId,
    });
    const item = await a.as.OPERATOR.query(api.items.getItem, { id: itemId });
    expect(item.unit).toBe("kg");
    expect(item.purchaseUnitId).toBe(tonneId);
  });
});
