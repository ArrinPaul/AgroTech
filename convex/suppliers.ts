import { ConvexError, v } from "convex/values";
import { MANAGE_ROLES } from "./lib/auth";
import { orgMutation, orgQuery } from "./lib/orgFunctions";
import { logAudit } from "./lib/activity";

export const createSupplier = orgMutation({
  args: {
    name: v.string(),
    contactEmail: v.optional(v.string()),
    phone: v.optional(v.string()),
    leadTimeDays: v.optional(v.number()),
    notes: v.optional(v.string()),
    organizationId: v.id("organizations"),
  },
  roles: MANAGE_ROLES,
  handler: async (ctx, args) => {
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
      performedBy: ctx.user._id,
      organizationId: ctx.orgId,
      details: { name },
    });
    return id;
  },
});

export const listSuppliers = orgQuery({
  args: { organizationId: v.id("organizations") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("suppliers")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .collect();
  },
});

export const deleteSupplier = orgMutation({
  args: { id: v.id("suppliers") },
  roles: MANAGE_ROLES,
  handler: async (ctx, args) => {
    const doc = await ctx.getOrgDoc("suppliers", args.id, "Supplier");
    await ctx.db.delete(args.id);
    await logAudit(ctx, {
      action: "DELETE_SUPPLIER",
      entityType: "supplier",
      entityId: args.id,
      performedBy: ctx.user._id,
      organizationId: doc.organizationId,
      details: { name: doc.name },
    });
    return args.id;
  },
});
