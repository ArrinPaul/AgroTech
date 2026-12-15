import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { MANAGE_ROLES, requireOrgDoc, requireOrganization } from "./lib/auth";
import { logAudit } from "./lib/activity";

export const createSupplier = mutation({
  args: {
    name: v.string(),
    contactEmail: v.optional(v.string()),
    phone: v.optional(v.string()),
    leadTimeDays: v.optional(v.number()),
    notes: v.optional(v.string()),
    organizationId: v.id("organizations"),
  },
  handler: async (ctx, args) => {
    const user = await requireOrganization(ctx, args.organizationId, MANAGE_ROLES);
    const name = args.name.trim();
    if (!name || name.length > 100) {
      throw new ConvexError("Supplier name must be 1–100 characters");
    }
    if (args.leadTimeDays !== undefined && (!Number.isFinite(args.leadTimeDays) || args.leadTimeDays < 0)) {
      throw new ConvexError("Lead time cannot be negative");
    }
    const now = Date.now();
    const id = await ctx.db.insert("suppliers", {
      name,
      contactEmail: args.contactEmail?.trim() || undefined,
      phone: args.phone?.trim() || undefined,
      leadTimeDays: args.leadTimeDays,
      notes: args.notes?.trim() || undefined,
      organizationId: args.organizationId,
      createdAt: now,
      updatedAt: now,
    });
    await logAudit(ctx, {
      action: "CREATE_SUPPLIER",
      entityType: "supplier",
      entityId: id,
      performedBy: user._id,
      organizationId: args.organizationId,
      details: { name },
    });
    return id;
  },
});

export const listSuppliers = query({
  args: { organizationId: v.id("organizations") },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId);
    return await ctx.db
      .query("suppliers")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .collect();
  },
});

export const deleteSupplier = mutation({
  args: { id: v.id("suppliers") },
  handler: async (ctx, args) => {
    const { doc, user } = await requireOrgDoc(ctx, "suppliers", args.id, "Supplier", MANAGE_ROLES);
    await ctx.db.delete(args.id);
    await logAudit(ctx, {
      action: "DELETE_SUPPLIER",
      entityType: "supplier",
      entityId: args.id,
      performedBy: user._id,
      organizationId: doc.organizationId,
      details: { name: doc.name },
    });
    return args.id;
  },
});
