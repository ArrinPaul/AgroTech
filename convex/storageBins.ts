import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { MANAGE_ROLES, requireOrgDoc, requireOrganization } from "./lib/auth";
import { logAudit } from "./lib/activity";

export const createBin = mutation({
  args: {
    warehouseId: v.id("warehouses"),
    code: v.string(),
    zone: v.optional(v.string()),
    capacity: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { doc: wh, user } = await requireOrgDoc(ctx, "warehouses", args.warehouseId, "Warehouse", MANAGE_ROLES);
    const code = args.code.trim();
    if (!code || code.length > 50) {
      throw new ConvexError("Bin code must be 1–50 characters");
    }
    if (args.capacity !== undefined && (!Number.isFinite(args.capacity) || args.capacity <= 0)) {
      throw new ConvexError("Bin capacity must be greater than 0");
    }
    const now = Date.now();
    const id = await ctx.db.insert("storageBins", {
      warehouseId: args.warehouseId,
      code,
      zone: args.zone?.trim() || undefined,
      capacity: args.capacity,
      organizationId: wh.organizationId,
      createdAt: now,
      updatedAt: now,
    });
    await logAudit(ctx, {
      action: "CREATE_BIN",
      entityType: "storageBin",
      entityId: id,
      performedBy: user._id,
      organizationId: wh.organizationId,
      details: { warehouseId: args.warehouseId, code, zone: args.zone },
    });
    return id;
  },
});

export const listBinsByWarehouse = query({
  args: { warehouseId: v.id("warehouses") },
  handler: async (ctx, args) => {
    await requireOrgDoc(ctx, "warehouses", args.warehouseId, "Warehouse");
    return await ctx.db
      .query("storageBins")
      .withIndex("by_warehouse", (q) => q.eq("warehouseId", args.warehouseId))
      .collect();
  },
});

export const listBins = query({
  args: { organizationId: v.id("organizations") },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId);
    return await ctx.db
      .query("storageBins")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .collect();
  },
});

export const deleteBin = mutation({
  args: { id: v.id("storageBins") },
  handler: async (ctx, args) => {
    const { doc, user } = await requireOrgDoc(ctx, "storageBins", args.id, "Storage bin", MANAGE_ROLES);
    await ctx.db.delete(args.id);
    await logAudit(ctx, {
      action: "DELETE_BIN",
      entityType: "storageBin",
      entityId: args.id,
      performedBy: user._id,
      organizationId: doc.organizationId,
      details: { code: doc.code },
    });
    return args.id;
  },
});
