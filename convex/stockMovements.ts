import { v } from "convex/values";
import { query } from "./_generated/server";
import { requireOrganization } from "./lib/auth";

/** List stock ledger movements for an organization, newest first. */
export const listStockMovements = query({
  args: {
    organizationId: v.id("organizations"),
    entityType: v.optional(v.union(v.literal("crop"), v.literal("item"), v.literal("resource"))),
    entityId: v.optional(v.string()),
    warehouseId: v.optional(v.id("warehouses")),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId);

    const limit = Math.min(Math.max(args.limit ?? 100, 1), 500);
    let rows = args.warehouseId
      ? await ctx.db
          .query("stockMovements")
          .withIndex("by_warehouse", (q) => q.eq("warehouseId", args.warehouseId))
          .order("desc")
          .collect()
      : args.entityType && args.entityId
        ? await ctx.db
            .query("stockMovements")
            .withIndex("by_entity", (q) =>
              q.eq("entityType", args.entityType!).eq("entityId", args.entityId!)
            )
            .order("desc")
            .collect()
        : await ctx.db
            .query("stockMovements")
            .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
            .order("desc")
            .take(limit);

    // Ensure strict org isolation even when querying by entity/warehouse index
    rows = rows.filter((r) => r.organizationId === args.organizationId);
    if (args.entityType) {
      rows = rows.filter((r) => r.entityType === args.entityType);
    }
    if (args.entityId) {
      rows = rows.filter((r) => r.entityId === args.entityId);
    }
    if (args.warehouseId) {
      rows = rows.filter((r) => r.warehouseId === args.warehouseId);
    }
    return rows.slice(0, limit);
  },
});
