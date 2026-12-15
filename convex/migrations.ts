import { internalMutation } from "./_generated/server";
import type { Id } from "./_generated/dataModel";

/**
 * Idempotent migration: copy legacy `crops` -> `items`, `cropResources` -> `itemResources`,
 * backfill `itemId` on `allocations`, `transfers`, and `resourceUsageHistory`, and update
 * `stockMovements.entityType` `"crop"` -> `"item"`.
 */
export const migrateCropsToItems = internalMutation({
  args: {},
  handler: async (ctx) => {
    const crops = await ctx.db.query("crops").collect();
    const cropToItem = new Map<Id<"crops">, Id<"items">>();
    let itemsCreated = 0;

    for (const crop of crops) {
      const existing = await ctx.db
        .query("items")
        .withIndex("by_migrated_crop", (q) => q.eq("migratedFromCropId", crop._id))
        .first();
      if (existing) {
        cropToItem.set(crop._id, existing._id);
        continue;
      }
      const itemId = await ctx.db.insert("items", {
        name: crop.name,
        sku: crop.sku,
        barcode: crop.barcode,
        category: crop.category,
        unit: crop.unit,
        unitCost: crop.unitCost,
        quantity: crop.quantity,
        status: crop.status,
        migratedFromCropId: crop._id,
        organizationId: crop.organizationId,
        createdAt: crop.createdAt,
        updatedAt: crop.updatedAt,
      });
      cropToItem.set(crop._id, itemId);
      itemsCreated++;
    }

    let linksCreated = 0;
    const cropResources = await ctx.db.query("cropResources").collect();
    for (const link of cropResources) {
      const itemId = cropToItem.get(link.cropId);
      if (!itemId) continue;
      const existingLinks = await ctx.db
        .query("itemResources")
        .withIndex("by_item", (q) => q.eq("itemId", itemId))
        .collect();
      if (existingLinks.some((l) => l.resourceId === link.resourceId)) continue;
      await ctx.db.insert("itemResources", {
        itemId,
        resourceId: link.resourceId,
        requiredQuantity: link.requiredQuantity,
        createdAt: link.createdAt,
      });
      linksCreated++;
    }

    let allocationsPatched = 0;
    const allocations = await ctx.db.query("allocations").collect();
    for (const alloc of allocations) {
      if (!alloc.itemId && alloc.cropId) {
        const itemId = cropToItem.get(alloc.cropId);
        if (itemId) {
          await ctx.db.patch(alloc._id, { itemId });
          allocationsPatched++;
        }
      }
    }

    let transfersPatched = 0;
    const transfers = await ctx.db.query("transfers").collect();
    for (const tr of transfers) {
      if (!tr.itemId && tr.cropId) {
        const itemId = cropToItem.get(tr.cropId);
        if (itemId) {
          await ctx.db.patch(tr._id, { itemId });
          transfersPatched++;
        }
      }
    }

    let usagePatched = 0;
    const usageRows = await ctx.db.query("resourceUsageHistory").collect();
    for (const u of usageRows) {
      if (!u.itemId && u.cropId) {
        const itemId = cropToItem.get(u.cropId);
        if (itemId) {
          await ctx.db.patch(u._id, { itemId });
          usagePatched++;
        }
      }
    }

    let movementsPatched = 0;
    const movements = await ctx.db.query("stockMovements").collect();
    for (const m of movements) {
      if (m.entityType === "crop") {
        const itemId = cropToItem.get(m.entityId as Id<"crops">);
        if (itemId) {
          await ctx.db.patch(m._id, { entityType: "item", entityId: itemId });
          movementsPatched++;
        }
      }
    }

    return {
      itemsCreated,
      linksCreated,
      allocationsPatched,
      transfersPatched,
      usagePatched,
      movementsPatched,
    };
  },
});
