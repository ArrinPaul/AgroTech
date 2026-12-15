import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { MANAGE_ROLES, requireOrgDoc, requireOrganization } from "./lib/auth";
import { logAudit } from "./lib/activity";

export const listCategories = query({
  args: { organizationId: v.id("organizations") },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId);
    return await ctx.db
      .query("itemCategories")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .collect();
  },
});

export const createCategory = mutation({
  args: {
    organizationId: v.id("organizations"),
    name: v.string(),
    parentId: v.optional(v.id("itemCategories")),
    description: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireOrganization(ctx, args.organizationId, MANAGE_ROLES);
    const name = args.name.trim();
    if (!name || name.length > 80) {
      throw new ConvexError("Category name must be 1–80 characters");
    }
    if (args.parentId) {
      const parent = await ctx.db.get(args.parentId);
      if (!parent || parent.organizationId !== args.organizationId) {
        throw new ConvexError("Parent category not found");
      }
    }
    const now = Date.now();
    const id = await ctx.db.insert("itemCategories", {
      organizationId: args.organizationId,
      name,
      parentId: args.parentId,
      description: args.description?.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    });
    await logAudit(ctx, {
      action: "CREATE_CATEGORY",
      entityType: "itemCategory",
      entityId: id,
      performedBy: user._id,
      organizationId: args.organizationId,
      details: { name, parentId: args.parentId },
    });
    return id;
  },
});

export const updateCategory = mutation({
  args: {
    id: v.id("itemCategories"),
    name: v.optional(v.string()),
    parentId: v.optional(v.id("itemCategories")),
    description: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { doc, user } = await requireOrgDoc(
      ctx,
      "itemCategories",
      args.id,
      "Category",
      MANAGE_ROLES
    );
    const updates: {
      name?: string;
      parentId?: Id<"itemCategories">;
      description?: string;
      updatedAt: number;
    } = { updatedAt: Date.now() };

    if (args.name !== undefined) {
      const name = args.name.trim();
      if (!name || name.length > 80) throw new ConvexError("Category name must be 1–80 characters");
      updates.name = name;
    }
    if (args.description !== undefined) {
      updates.description = args.description.trim() || undefined;
    }
    if (args.parentId !== undefined) {
      if (args.parentId === args.id) {
        throw new ConvexError("Category cannot be its own parent");
      }
      let cursor: Id<"itemCategories"> | undefined = args.parentId;
      const visited = new Set<string>([args.id]);
      while (cursor) {
        if (visited.has(cursor)) {
          throw new ConvexError("Category hierarchy cannot contain a cycle");
        }
        visited.add(cursor);
        const parent: Doc<"itemCategories"> | null = await ctx.db.get(cursor);
        if (!parent || parent.organizationId !== doc.organizationId) {
          throw new ConvexError("Parent category not found");
        }
        cursor = parent.parentId;
      }
      updates.parentId = args.parentId;
    }

    await ctx.db.patch(args.id, updates);
    await logAudit(ctx, {
      action: "UPDATE_CATEGORY",
      entityType: "itemCategory",
      entityId: args.id,
      performedBy: user._id,
      organizationId: doc.organizationId,
      details: updates,
    });
    return args.id;
  },
});

export const deleteCategory = mutation({
  args: { id: v.id("itemCategories") },
  handler: async (ctx, args) => {
    const { doc, user } = await requireOrgDoc(
      ctx,
      "itemCategories",
      args.id,
      "Category",
      MANAGE_ROLES
    );
    const child = await ctx.db
      .query("itemCategories")
      .withIndex("by_parent", (q) => q.eq("parentId", args.id))
      .first();
    if (child) {
      throw new ConvexError(`Cannot delete "${doc.name}": it has child categories`);
    }
    const item = await ctx.db
      .query("items")
      .withIndex("by_category", (q) => q.eq("categoryId", args.id))
      .first();
    if (item) {
      throw new ConvexError(`Cannot delete "${doc.name}": it is assigned to items`);
    }
    await ctx.db.delete(args.id);
    await logAudit(ctx, {
      action: "DELETE_CATEGORY",
      entityType: "itemCategory",
      entityId: args.id,
      performedBy: user._id,
      organizationId: doc.organizationId,
      details: { name: doc.name },
    });
    return args.id;
  },
});
