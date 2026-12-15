import { ConvexError, v } from "convex/values";
import { orgMutation, orgQuery } from "./lib/orgFunctions";

export const listSavedViews = orgQuery({
  args: {
    organizationId: v.id("organizations"),
    entity: v.string(),
  },
  handler: async (ctx, args) => {
    const views = await ctx.db
      .query("savedViews")
      .withIndex("by_org_entity", (q) =>
        q.eq("organizationId", args.organizationId).eq("entity", args.entity)
      )
      .collect();

    // Return views created by the caller OR shared within the same organization
    return views.filter((v) => v.userId === ctx.user._id || v.shared);
  },
});

export const createSavedView = orgMutation({
  args: {
    organizationId: v.id("organizations"),
    entity: v.string(),
    name: v.string(),
    filters: v.optional(v.any()),
    columns: v.optional(v.array(v.string())),
    sort: v.optional(
      v.object({
        field: v.string(),
        direction: v.union(v.literal("asc"), v.literal("desc")),
      })
    ),
    shared: v.boolean(),
  },
  handler: async (ctx, args) => {
    const name = args.name.trim();
    const entity = args.entity.trim();
    if (!name || name.length > 80) {
      throw new ConvexError("View name must be 1–80 characters");
    }
    if (!entity || entity.length > 60) {
      throw new ConvexError("Entity name is required");
    }
    const now = Date.now();
    return await ctx.db.insert("savedViews", {
      organizationId: args.organizationId,
      userId: ctx.user._id,
      entity,
      name,
      filters: args.filters,
      columns: args.columns,
      sort: args.sort,
      shared: args.shared,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const deleteSavedView = orgMutation({
  args: { id: v.id("savedViews") },
  handler: async (ctx, args) => {
    const doc = await ctx.getOrgDoc("savedViews", args.id, "Saved view");
    if (doc.userId !== ctx.user._id && ctx.role !== "ADMIN") {
      throw new ConvexError("Permission denied: only the view owner or an ADMIN can delete this view");
    }
    await ctx.db.delete(args.id);
    return args.id;
  },
});
