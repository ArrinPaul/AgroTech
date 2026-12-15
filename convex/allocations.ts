import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { ALL_ROLES, requireOrgDoc, requireOrganization } from "./lib/auth";
import { enforceRateLimit } from "./lib/rateLimit";
import { checkResourceAlert, checkWarehouseAlert, invalidateAiCache, logAudit } from "./lib/activity";
import { allocatedQuantityForCrop } from "./crops";

// Legacy rows can lack foreign-key ids, and db.get(undefined) throws.
// Read-only enrichment uses these so one bad row cannot crash a whole list.
const getCrop = async (ctx: QueryCtx, id?: Id<"crops">): Promise<Doc<"crops"> | null> =>
  id ? await ctx.db.get(id) : null;
const getWarehouse = async (ctx: QueryCtx, id?: Id<"warehouses">): Promise<Doc<"warehouses"> | null> =>
  id ? await ctx.db.get(id) : null;
const getUser = async (ctx: QueryCtx, id?: Id<"users">): Promise<Doc<"users"> | null> =>
  id ? await ctx.db.get(id) : null;

// Allocate crop quantity to a warehouse (any member).
// Runs as one transaction: validate → deduct resources → fill warehouse →
// record allocation + usage history → audit → alerts.
export const allocateCropToWarehouse = mutation({
  args: {
    cropId: v.id("crops"),
    warehouseId: v.id("warehouses"),
    quantity: v.number(),
    batchNumber: v.optional(v.string()),
    expiresAt: v.optional(v.number()),
    binId: v.optional(v.id("storageBins")),
    organizationId: v.id("organizations"),
  },
  handler: async (ctx, args) => {
    const currentUser = await requireOrganization(ctx, args.organizationId, ALL_ROLES);
    await enforceRateLimit(ctx, currentUser._id, "allocate");

    // Step 0: Validate quantity
    if (!Number.isFinite(args.quantity) || args.quantity <= 0) {
      throw new ConvexError("Quantity must be greater than 0");
    }

    // Step 1: Validate warehouse exists and belongs to org
    const warehouse = await ctx.db.get(args.warehouseId);
    if (!warehouse || warehouse.organizationId !== args.organizationId) {
      throw new ConvexError("Warehouse not found");
    }
    if (args.binId) {
      const bin = await ctx.db.get(args.binId);
      if (!bin || bin.organizationId !== args.organizationId || bin.warehouseId !== args.warehouseId) {
        throw new ConvexError("Storage bin not found in selected warehouse");
      }
    }

    // Step 2: Check capacity
    const remainingCapacity = warehouse.totalCapacity - warehouse.usedCapacity;
    if (remainingCapacity < args.quantity) {
      throw new ConvexError(`Insufficient warehouse capacity. Available: ${remainingCapacity}, Required: ${args.quantity}`);
    }

    // Step 3: Validate crop exists and has enough unallocated quantity
    const crop = await ctx.db.get(args.cropId);
    if (!crop || crop.organizationId !== args.organizationId) {
      throw new ConvexError("Crop not found");
    }
    const alreadyAllocated = await allocatedQuantityForCrop(ctx, args.cropId);
    const unallocated = crop.quantity - alreadyAllocated;
    if (args.quantity > unallocated) {
      throw new ConvexError(
        `Not enough ${crop.name} left to allocate. Unallocated: ${unallocated}, Requested: ${args.quantity}`
      );
    }

    // Step 4: Check resource requirements
    const cropResources = await ctx.db
      .query("cropResources")
      .withIndex("by_crop", (q) => q.eq("cropId", args.cropId))
      .collect();

    const requirements = [];
    const insufficient: string[] = [];
    for (const link of cropResources) {
      const resource = await ctx.db.get(link.resourceId);
      if (!resource) continue;
      const requiredTotal = link.requiredQuantity * args.quantity;
      requirements.push({ link, resource, requiredTotal });
      if (resource.stockQuantity < requiredTotal) {
        insufficient.push(`${resource.name}: need ${requiredTotal}, have ${resource.stockQuantity}`);
      }
    }
    if (insufficient.length > 0) {
      throw new ConvexError(`Insufficient resources: ${insufficient.join("; ")}`);
    }

    const now = Date.now();

    // Step 5: Deduct resource stock
    for (const { resource, requiredTotal } of requirements) {
      await ctx.db.patch(resource._id, {
        stockQuantity: resource.stockQuantity - requiredTotal,
        updatedAt: now,
      });
    }

    // Step 6: Increment warehouse used capacity
    await ctx.db.patch(args.warehouseId, {
      usedCapacity: warehouse.usedCapacity + args.quantity,
      updatedAt: now,
    });

    // Step 7: Create allocation record
    const allocationId = await ctx.db.insert("allocations", {
      cropId: args.cropId,
      warehouseId: args.warehouseId,
      allocatedQuantity: args.quantity,
      batchNumber: args.batchNumber?.trim() || undefined,
      expiresAt: args.expiresAt,
      binId: args.binId,
      createdBy: currentUser._id,
      organizationId: args.organizationId,
      createdAt: now,
    });

    // Step 8: Record exactly what was consumed (used for analytics and for
    // restoring the right amounts on deallocation)
    for (const { resource, requiredTotal } of requirements) {
      await ctx.db.insert("resourceUsageHistory", {
        resourceId: resource._id,
        quantityUsed: requiredTotal,
        allocationId,
        cropId: args.cropId,
        organizationId: args.organizationId,
        timestamp: now,
      });
    }

    // Step 9: Audit + alerts + cache
    await logAudit(ctx, {
      action: "ALLOCATION_CREATED",
      entityType: "allocation",
      entityId: allocationId,
      performedBy: currentUser._id,
      organizationId: args.organizationId,
      details: {
        cropId: args.cropId,
        crop: crop.name,
        warehouseId: args.warehouseId,
        warehouse: warehouse.name,
        quantity: args.quantity,
        resourcesUsed: requirements.map((r) => ({ resource: r.resource.name, quantity: r.requiredTotal })),
      },
    });
    await checkWarehouseAlert(ctx, args.warehouseId);
    for (const { resource } of requirements) await checkResourceAlert(ctx, resource._id);
    await invalidateAiCache(ctx, args.organizationId);

    return allocationId;
  },
});

// Deallocate (reverse an allocation) — any member
export const deallocate = mutation({
  args: { id: v.id("allocations") },
  handler: async (ctx, args) => {
    const { doc: allocation, user: currentUser } = await requireOrgDoc(
      ctx, "allocations", args.id, "Allocation", ALL_ROLES
    );
    await enforceRateLimit(ctx, currentUser._id, "deallocate");
    const now = Date.now();

    // Restore warehouse capacity
    const warehouse = await ctx.db.get(allocation.warehouseId);
    if (warehouse) {
      await ctx.db.patch(allocation.warehouseId, {
        usedCapacity: Math.max(0, warehouse.usedCapacity - allocation.allocatedQuantity),
        updatedAt: now,
      });
    }

    // Restore exactly what this allocation consumed. Allocations created before
    // usage history existed fall back to the crop's current requirements.
    const usage = await ctx.db
      .query("resourceUsageHistory")
      .withIndex("by_allocation", (q) => q.eq("allocationId", args.id))
      .collect();

    const restored: { resourceId: string; quantity: number }[] = [];
    if (usage.length > 0) {
      for (const u of usage) {
        const resource = await ctx.db.get(u.resourceId);
        if (resource) {
          await ctx.db.patch(u.resourceId, { stockQuantity: resource.stockQuantity + u.quantityUsed, updatedAt: now });
          restored.push({ resourceId: u.resourceId, quantity: u.quantityUsed });
        }
        await ctx.db.delete(u._id);
      }
    } else {
      const links = await ctx.db
        .query("cropResources")
        .withIndex("by_crop", (q) => q.eq("cropId", allocation.cropId))
        .collect();
      for (const link of links) {
        const resource = await ctx.db.get(link.resourceId);
        if (!resource) continue;
        const amount = link.requiredQuantity * allocation.allocatedQuantity;
        await ctx.db.patch(link.resourceId, { stockQuantity: resource.stockQuantity + amount, updatedAt: now });
        restored.push({ resourceId: link.resourceId, quantity: amount });
      }
    }

    await ctx.db.delete(args.id);

    const crop = await ctx.db.get(allocation.cropId);
    await logAudit(ctx, {
      action: "ALLOCATION_DELETED",
      entityType: "allocation",
      entityId: args.id,
      performedBy: currentUser._id,
      organizationId: allocation.organizationId,
      details: {
        cropId: allocation.cropId,
        crop: crop?.name,
        warehouseId: allocation.warehouseId,
        warehouse: warehouse?.name,
        quantity: allocation.allocatedQuantity,
        resourcesRestored: restored,
      },
    });
    await invalidateAiCache(ctx, allocation.organizationId);
    return args.id;
  },
});

// List all allocations (enriched with names)
export const listAllocations = query({
  args: { organizationId: v.id("organizations") },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId);
    const allocations = await ctx.db
      .query("allocations")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .collect();

    return await Promise.all(
      allocations.map(async (allocation) => {
        const [crop, warehouse, user] = await Promise.all([
          getCrop(ctx, allocation.cropId),
          getWarehouse(ctx, allocation.warehouseId),
          getUser(ctx, allocation.createdBy),
        ]);
        return {
          ...allocation,
          cropName: crop?.name || "Unknown",
          warehouseName: warehouse?.name || "Unknown",
          createdByName: user?.name || "Unknown",
        };
      })
    );
  },
});

// Allocations for a specific warehouse
export const getAllocationsForWarehouse = query({
  args: { warehouseId: v.id("warehouses") },
  handler: async (ctx, args) => {
    await requireOrgDoc(ctx, "warehouses", args.warehouseId, "Warehouse");
    const allocations = await ctx.db
      .query("allocations")
      .withIndex("by_warehouse", (q) => q.eq("warehouseId", args.warehouseId))
      .collect();
    return await Promise.all(
      allocations.map(async (allocation) => {
        const crop = await getCrop(ctx, allocation.cropId);
        const user = await getUser(ctx, allocation.createdBy);
        return { ...allocation, cropName: crop?.name || "Unknown", createdByName: user?.name || "Unknown" };
      })
    );
  },
});

// Allocations for a specific crop
export const getAllocationsForCrop = query({
  args: { cropId: v.id("crops") },
  handler: async (ctx, args) => {
    await requireOrgDoc(ctx, "crops", args.cropId, "Crop");
    const allocations = await ctx.db
      .query("allocations")
      .withIndex("by_crop", (q) => q.eq("cropId", args.cropId))
      .collect();
    return await Promise.all(
      allocations.map(async (allocation) => {
        const warehouse = await getWarehouse(ctx, allocation.warehouseId);
        const user = await getUser(ctx, allocation.createdBy);
        return { ...allocation, warehouseName: warehouse?.name || "Unknown", createdByName: user?.name || "Unknown" };
      })
    );
  },
});

// Single allocation with related documents
export const getAllocation = query({
  args: { id: v.id("allocations") },
  handler: async (ctx, args) => {
    const allocation = await ctx.db.get(args.id);
    if (!allocation) return null;
    await requireOrganization(ctx, allocation.organizationId);
    const [crop, warehouse, user] = await Promise.all([
      getCrop(ctx, allocation.cropId),
      getWarehouse(ctx, allocation.warehouseId),
      getUser(ctx, allocation.createdBy),
    ]);
    return { ...allocation, crop, warehouse, createdByUser: user };
  },
});

// Allocation totals
export const getAllocationSummary = query({
  args: { organizationId: v.id("organizations") },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId);
    const allocations = await ctx.db
      .query("allocations")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .collect();
    return {
      totalAllocations: allocations.length,
      totalQuantityAllocated: allocations.reduce((sum, a) => sum + a.allocatedQuantity, 0),
    };
  },
});
