import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireOrgDoc, requireOrganization } from "./lib/auth";
import { logAudit } from "./lib/activity";

export const listCustomRoles = query({
  args: { organizationId: v.id("organizations") },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId);
    return await ctx.db
      .query("customRoles")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .collect();
  },
});

export const createCustomRole = mutation({
  args: {
    organizationId: v.id("organizations"),
    name: v.string(),
    permissions: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireOrganization(ctx, args.organizationId, ["ADMIN"]);
    const name = args.name.trim();
    if (!name || name.length > 60) {
      throw new ConvexError("Role name must be 1–60 characters");
    }
    const now = Date.now();
    const id = await ctx.db.insert("customRoles", {
      organizationId: args.organizationId,
      name,
      permissions: Array.from(new Set(args.permissions.map((p) => p.trim()).filter(Boolean))),
      createdAt: now,
      updatedAt: now,
    });
    await logAudit(ctx, {
      action: "CREATE_CUSTOM_ROLE",
      entityType: "customRole",
      entityId: id,
      performedBy: user._id,
      organizationId: args.organizationId,
      details: { name, permissions: args.permissions },
    });
    return id;
  },
});

export const deleteCustomRole = mutation({
  args: { id: v.id("customRoles") },
  handler: async (ctx, args) => {
    const { doc, user } = await requireOrgDoc(ctx, "customRoles", args.id, "Custom role", ["ADMIN"]);
    await ctx.db.delete(args.id);
    await logAudit(ctx, {
      action: "DELETE_CUSTOM_ROLE",
      entityType: "customRole",
      entityId: args.id,
      performedBy: user._id,
      organizationId: doc.organizationId,
      details: { name: doc.name },
    });
    return args.id;
  },
});

export const assignCustomRoleToUser = mutation({
  args: {
    userId: v.id("users"),
    customRoleId: v.optional(v.id("customRoles")),
  },
  handler: async (ctx, args) => {
    const target = await ctx.db.get(args.userId);
    if (!target || !target.organizationId) {
      throw new ConvexError("User not found");
    }
    const admin = await requireOrganization(ctx, target.organizationId, ["ADMIN"]);
    if (args.customRoleId) {
      const role = await ctx.db.get(args.customRoleId);
      if (!role || role.organizationId !== target.organizationId) {
        throw new ConvexError("Custom role not found");
      }
    }
    await ctx.db.patch(args.userId, { customRoleId: args.customRoleId, updatedAt: Date.now() });
    await logAudit(ctx, {
      action: "ASSIGN_CUSTOM_ROLE",
      entityType: "user",
      entityId: args.userId,
      performedBy: admin._id,
      organizationId: target.organizationId,
      details: { customRoleId: args.customRoleId },
    });
    return args.userId;
  },
});

export const listWarehousePermissions = query({
  args: { organizationId: v.id("organizations") },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId, ["ADMIN"]);
    return await ctx.db
      .query("warehousePermissions")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .collect();
  },
});

export const setWarehousePermission = mutation({
  args: {
    organizationId: v.id("organizations"),
    userId: v.id("users"),
    warehouseId: v.id("warehouses"),
    canRead: v.boolean(),
    canWrite: v.boolean(),
  },
  handler: async (ctx, args) => {
    const admin = await requireOrganization(ctx, args.organizationId, ["ADMIN"]);
    const [targetUser, wh] = await Promise.all([
      ctx.db.get(args.userId),
      ctx.db.get(args.warehouseId),
    ]);
    if (!targetUser || targetUser.organizationId !== args.organizationId) {
      throw new ConvexError("User not found in organization");
    }
    if (!wh || wh.organizationId !== args.organizationId) {
      throw new ConvexError("Warehouse not found");
    }

    const existing = await ctx.db
      .query("warehousePermissions")
      .withIndex("by_user_warehouse", (q) =>
        q.eq("userId", args.userId).eq("warehouseId", args.warehouseId)
      )
      .first();

    const now = Date.now();
    if (existing) {
      await ctx.db.patch(existing._id, {
        canRead: args.canRead || args.canWrite,
        canWrite: args.canWrite,
        updatedAt: now,
      });
      return existing._id;
    }

    const id = await ctx.db.insert("warehousePermissions", {
      organizationId: args.organizationId,
      userId: args.userId,
      warehouseId: args.warehouseId,
      canRead: args.canRead || args.canWrite,
      canWrite: args.canWrite,
      createdAt: now,
      updatedAt: now,
    });
    await logAudit(ctx, {
      action: "SET_WAREHOUSE_PERMISSION",
      entityType: "warehousePermission",
      entityId: id,
      performedBy: admin._id,
      organizationId: args.organizationId,
      details: { userId: args.userId, warehouseId: args.warehouseId, canRead: args.canRead, canWrite: args.canWrite },
    });
    return id;
  },
});

export const removeWarehousePermission = mutation({
  args: {
    organizationId: v.id("organizations"),
    userId: v.id("users"),
    warehouseId: v.id("warehouses"),
  },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId, ["ADMIN"]);
    const existing = await ctx.db
      .query("warehousePermissions")
      .withIndex("by_user_warehouse", (q) =>
        q.eq("userId", args.userId).eq("warehouseId", args.warehouseId)
      )
      .first();
    if (existing) {
      await ctx.db.delete(existing._id);
    }
    return true;
  },
});
