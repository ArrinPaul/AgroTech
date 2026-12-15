import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getCurrentUser, requireOrganization, requireUser } from "./lib/auth";
import { logAudit } from "./lib/activity";
import { industryValidator } from "./lib/domain";

// Organizations are tenants. A user belongs to exactly one (users.organizationId).

// Create a new organization (signed-in users only; caller is not moved into it)
export const createOrganization = mutation({
  args: { name: v.string() },
  handler: async (ctx, args) => {
    await requireUser(ctx);
    const name = args.name.trim();
    if (!name) throw new ConvexError("Organization name is required");
    return await ctx.db.insert("organizations", {
      name,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
  },
});

// Get organization by ID (members only)
export const getOrganization = query({
  args: { id: v.id("organizations") },
  handler: async (ctx, args) => {
    const user = await getCurrentUser(ctx);
    if (!user || user.organizationId !== args.id) return null;
    return await ctx.db.get(args.id);
  },
});

// List organizations the signed-in user belongs to
export const listOrganizations = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user?.organizationId) return [];
    const org = await ctx.db.get(user.organizationId);
    return org ? [org] : [];
  },
});

// Update organization name and/or industry profile (Admin only)
export const updateOrganization = mutation({
  args: {
    id: v.id("organizations"),
    name: v.optional(v.string()),
    industry: v.optional(industryValidator),
    capacityWarningPct: v.optional(v.number()),
    capacityCriticalPct: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const me = await requireOrganization(ctx, args.id, ["ADMIN"]);
    const updates: {
      name?: string;
      industry?: typeof args.industry;
      capacityWarningPct?: number;
      capacityCriticalPct?: number;
      updatedAt: number;
    } = {
      updatedAt: Date.now(),
    };
    if (args.name !== undefined) {
      const name = args.name.trim();
      if (!name) throw new ConvexError("Organization name is required");
      updates.name = name;
    }
    if (args.industry !== undefined) {
      updates.industry = args.industry;
    }
    if (args.capacityWarningPct !== undefined) {
      if (!Number.isFinite(args.capacityWarningPct) || args.capacityWarningPct < 1 || args.capacityWarningPct > 99) {
        throw new ConvexError("Warning threshold must be between 1 and 99");
      }
      updates.capacityWarningPct = args.capacityWarningPct;
    }
    if (args.capacityCriticalPct !== undefined) {
      if (!Number.isFinite(args.capacityCriticalPct) || args.capacityCriticalPct < 1 || args.capacityCriticalPct > 100) {
        throw new ConvexError("Critical threshold must be between 1 and 100");
      }
      updates.capacityCriticalPct = args.capacityCriticalPct;
    }
    await ctx.db.patch(args.id, updates);
    await logAudit(ctx, {
      action: "UPDATE_ORGANIZATION", entityType: "organization", entityId: args.id,
      performedBy: me._id, organizationId: args.id,
      details: {
        name: updates.name,
        industry: updates.industry,
        capacityWarningPct: updates.capacityWarningPct,
        capacityCriticalPct: updates.capacityCriticalPct,
      },
    });
    return args.id;
  },
});

// Delete organization (Admin only; must be empty of users and warehouses)
export const deleteOrganization = mutation({
  args: { id: v.id("organizations") },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.id, ["ADMIN"]);
    const users = await ctx.db
      .query("users")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.id))
      .collect();
    if (users.length > 0) {
      throw new ConvexError("Cannot delete organization with existing users");
    }
    const warehouses = await ctx.db
      .query("warehouses")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.id))
      .collect();
    if (warehouses.length > 0) {
      throw new ConvexError("Cannot delete organization with existing warehouses");
    }
    await ctx.db.delete(args.id);
    return args.id;
  },
});
