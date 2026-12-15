import { ConvexError, v } from "convex/values";
import type { QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { MANAGE_ROLES } from "./lib/auth";
import { orgMutation, orgQuery } from "./lib/orgFunctions";
import { enforceRateLimit } from "./lib/rateLimit";
import { invalidateAiCache, logAudit } from "./lib/activity";
import { applyCropQuantityChange, recordStockMovement } from "./lib/stockLedger";
import { itemStatusValidator as statusValidator } from "./lib/domain";

export async function allocatedQuantityForCrop(ctx: QueryCtx, cropId: Id<"crops">) {
  const allocations = await ctx.db
    .query("allocations")
    .withIndex("by_crop", (q) => q.eq("cropId", cropId))
    .collect();
  return allocations.reduce((sum, a) => sum + a.allocatedQuantity, 0);
}

function cleanName(name: string) {
  const t = name.trim();
  if (!t) throw new ConvexError("Crop name is required");
  if (t.length > 100) throw new ConvexError("Crop name must be at most 100 characters");
  return t;
}

// Create a new crop / inventory item (Admin / Manager)
export const createCrop = orgMutation({
  args: {
    name: v.string(),
    quantity: v.number(),
    status: v.optional(statusValidator),
    sku: v.optional(v.string()),
    barcode: v.optional(v.string()),
    category: v.optional(v.string()),
    unit: v.optional(v.string()),
    unitCost: v.optional(v.number()),
    organizationId: v.id("organizations"),
  },
  roles: MANAGE_ROLES,
  handler: async (ctx, args) => {
    await enforceRateLimit(ctx, ctx.user._id, "create_crop");
    if (!Number.isFinite(args.quantity) || args.quantity < 0) {
      throw new ConvexError("Quantity cannot be negative");
    }
    if (args.unitCost !== undefined && (!Number.isFinite(args.unitCost) || args.unitCost < 0)) {
      throw new ConvexError("Unit cost cannot be negative");
    }
    const name = cleanName(args.name);
    const now = Date.now();
    const cropId = await ctx.db.insert("crops", {
      name,
      sku: args.sku?.trim() || undefined,
      barcode: args.barcode?.trim() || undefined,
      category: args.category?.trim() || undefined,
      unit: args.unit?.trim() || undefined,
      unitCost: args.unitCost,
      quantity: args.quantity,
      status: args.status ?? "PLANTED",
      organizationId: args.organizationId,
      createdAt: now,
      updatedAt: now,
    });
    if (args.quantity > 0) {
      await recordStockMovement(ctx, {
        organizationId: args.organizationId,
        entityType: "crop",
        entityId: cropId,
        type: "IN",
        delta: args.quantity,
        balanceAfter: args.quantity,
        reason: "Initial item quantity",
        referenceType: "crop",
        referenceId: cropId,
        performedBy: ctx.user._id,
        createdAt: now,
      });
    }
    await logAudit(ctx, {
      action: "CREATE_CROP", entityType: "crop", entityId: cropId,
      performedBy: ctx.user._id, organizationId: args.organizationId, details: { name, quantity: args.quantity },
    });
    await invalidateAiCache(ctx, args.organizationId);
    return cropId;
  },
});

// Get crop by ID
export const getCrop = orgQuery({
  args: { id: v.id("crops") },
  handler: async (ctx, args) => {
    return await ctx.getOrgDoc("crops", args.id, "Crop");
  },
});

// List crops by organization
export const listCrops = orgQuery({
  args: {
    organizationId: v.id("organizations"),
    status: v.optional(statusValidator),
  },
  handler: async (ctx, args) => {
    let crops = await ctx.db
      .query("crops")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .collect();
    if (args.status) {
      crops = crops.filter((crop) => crop.status === args.status);
    }
    return crops;
  },
});

// Update crop. Name/quantity need Admin/Manager; a status-only change is open to Operators.
export const updateCrop = orgMutation({
  args: {
    id: v.id("crops"),
    name: v.optional(v.string()),
    quantity: v.optional(v.number()),
    status: v.optional(statusValidator),
    sku: v.optional(v.string()),
    barcode: v.optional(v.string()),
    category: v.optional(v.string()),
    unit: v.optional(v.string()),
    unitCost: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const statusOnly =
      args.name === undefined &&
      args.quantity === undefined &&
      args.sku === undefined &&
      args.barcode === undefined &&
      args.category === undefined &&
      args.unit === undefined &&
      args.unitCost === undefined;
    if (!statusOnly && !MANAGE_ROLES.includes(ctx.role)) {
      throw new ConvexError(
        `Permission denied: this action needs one of [${MANAGE_ROLES.join(", ")}], your role is ${ctx.role}.`
      );
    }
    const crop = await ctx.getOrgDoc("crops", args.id, "Crop");

    const updates: {
      name?: string;
      quantity?: number;
      status?: typeof crop.status;
      sku?: string;
      barcode?: string;
      category?: string;
      unit?: string;
      unitCost?: number;
      updatedAt: number;
    } = {
      updatedAt: Date.now(),
    };
    if (args.name !== undefined) updates.name = cleanName(args.name);
    if (args.status !== undefined) updates.status = args.status;
    if (args.sku !== undefined) updates.sku = args.sku.trim() || undefined;
    if (args.barcode !== undefined) updates.barcode = args.barcode.trim() || undefined;
    if (args.category !== undefined) updates.category = args.category.trim() || undefined;
    if (args.unit !== undefined) updates.unit = args.unit.trim() || undefined;
    if (args.unitCost !== undefined) {
      if (!Number.isFinite(args.unitCost) || args.unitCost < 0) {
        throw new ConvexError("Unit cost cannot be negative");
      }
      updates.unitCost = args.unitCost;
    }
    if (args.quantity !== undefined) {
      if (!Number.isFinite(args.quantity) || args.quantity < 0) {
        throw new ConvexError("Quantity cannot be negative");
      }
      const allocated = await allocatedQuantityForCrop(ctx, args.id);
      if (args.quantity < allocated) {
        throw new ConvexError(`Quantity cannot be less than what is already allocated (${allocated})`);
      }
      const delta = args.quantity - crop.quantity;
      if (delta !== 0) {
        await applyCropQuantityChange(ctx, {
          cropId: args.id,
          delta,
          type: "ADJUST",
          reason: "Item quantity updated",
          performedBy: ctx.user._id,
          referenceType: "crop",
          referenceId: args.id,
          now: updates.updatedAt,
        });
      }
    }

    await ctx.db.patch(args.id, updates);
    await logAudit(ctx, {
      action: statusOnly ? "UPDATE_CROP_STATUS" : "UPDATE_CROP", entityType: "crop", entityId: args.id,
      performedBy: ctx.user._id, organizationId: crop.organizationId,
      details: { name: updates.name, quantity: updates.quantity, status: updates.status, previousStatus: crop.status },
    });
    await invalidateAiCache(ctx, crop.organizationId);
    return args.id;
  },
});

// Update crop status (any member)
export const updateCropStatus = orgMutation({
  args: { id: v.id("crops"), status: statusValidator },
  handler: async (ctx, args) => {
    const crop = await ctx.getOrgDoc("crops", args.id, "Crop");
    await ctx.db.patch(args.id, { status: args.status, updatedAt: Date.now() });
    await logAudit(ctx, {
      action: "UPDATE_CROP_STATUS", entityType: "crop", entityId: args.id,
      performedBy: ctx.user._id, organizationId: crop.organizationId,
      details: { status: args.status, previousStatus: crop.status },
    });
    return args.id;
  },
});

// Delete crop (Admin / Manager). Blocked while allocations exist.
export const deleteCrop = orgMutation({
  args: { id: v.id("crops") },
  roles: MANAGE_ROLES,
  handler: async (ctx, args) => {
    const crop = await ctx.getOrgDoc("crops", args.id, "Crop");
    await enforceRateLimit(ctx, ctx.user._id, "delete_crop");
    const allocation = await ctx.db
      .query("allocations")
      .withIndex("by_crop", (q) => q.eq("cropId", args.id))
      .first();
    if (allocation) {
      throw new ConvexError(`Cannot delete "${crop.name}": it still has allocations. Deallocate them first.`);
    }

    const cropResources = await ctx.db
      .query("cropResources")
      .withIndex("by_crop", (q) => q.eq("cropId", args.id))
      .collect();
    for (const link of cropResources) {
      await ctx.db.delete(link._id);
    }

    await ctx.db.delete(args.id);
    await logAudit(ctx, {
      action: "DELETE_CROP", entityType: "crop", entityId: args.id,
      performedBy: ctx.user._id, organizationId: crop.organizationId, details: { name: crop.name },
    });
    await invalidateAiCache(ctx, crop.organizationId);
    return args.id;
  },
});

// Get crop status distribution
export const getCropStatusDistribution = orgQuery({
  args: { organizationId: v.id("organizations") },
  handler: async (ctx, args) => {
    const crops = await ctx.db
      .query("crops")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .collect();
    const distribution: Record<string, number> = { PLANTED: 0, GROWING: 0, HARVESTED: 0, STORED: 0 };
    crops.forEach((crop) => {
      distribution[crop.status] = (distribution[crop.status] ?? 0) + 1;
    });
    return distribution;
  },
});
