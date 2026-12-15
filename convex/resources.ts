import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { ALL_ROLES, MANAGE_ROLES, requireOrgDoc, requireOrganization } from "./lib/auth";
import { enforceRateLimit } from "./lib/rateLimit";
import { LOW_STOCK_THRESHOLD, checkResourceAlert, invalidateAiCache, logAudit } from "./lib/activity";
import { applyResourceStockChange, recordStockMovement } from "./lib/stockLedger";
import { resourceTypeValidator as typeValidator } from "./lib/domain";

function cleanName(name: string) {
  const t = name.trim();
  if (!t) throw new ConvexError("Resource name is required");
  if (t.length > 100) throw new ConvexError("Resource name must be at most 100 characters");
  return t;
}

function checkStock(n: number) {
  if (!Number.isFinite(n) || n < 0) throw new ConvexError("Stock quantity cannot be negative");
}

// Create a new resource (Admin / Manager)
export const createResource = mutation({
  args: {
    name: v.string(),
    type: typeValidator,
    barcode: v.optional(v.string()),
    stockQuantity: v.number(),
    unit: v.optional(v.string()),
    unitCost: v.optional(v.number()),
    minStockThreshold: v.optional(v.number()),
    reorderQuantity: v.optional(v.number()),
    supplierId: v.optional(v.id("suppliers")),
    organizationId: v.id("organizations"),
  },
  handler: async (ctx, args) => {
    const user = await requireOrganization(ctx, args.organizationId, MANAGE_ROLES);
    await enforceRateLimit(ctx, user._id, "create_resource");
    checkStock(args.stockQuantity);
    if (args.unitCost !== undefined && (!Number.isFinite(args.unitCost) || args.unitCost < 0)) {
      throw new ConvexError("Unit cost cannot be negative");
    }
    if (args.minStockThreshold !== undefined && (!Number.isFinite(args.minStockThreshold) || args.minStockThreshold < 0)) {
      throw new ConvexError("Minimum stock threshold cannot be negative");
    }
    if (args.reorderQuantity !== undefined && (!Number.isFinite(args.reorderQuantity) || args.reorderQuantity < 0)) {
      throw new ConvexError("Reorder quantity cannot be negative");
    }
    if (args.supplierId) {
      const sup = await ctx.db.get(args.supplierId);
      if (!sup || sup.organizationId !== args.organizationId) {
        throw new ConvexError("Supplier not found");
      }
    }
    const name = cleanName(args.name);
    const now = Date.now();
    const resourceId = await ctx.db.insert("resources", {
      name,
      type: args.type,
      barcode: args.barcode?.trim() || undefined,
      stockQuantity: args.stockQuantity,
      unit: args.unit?.trim() || undefined,
      unitCost: args.unitCost,
      minStockThreshold: args.minStockThreshold,
      reorderQuantity: args.reorderQuantity,
      supplierId: args.supplierId,
      organizationId: args.organizationId,
      createdAt: now,
      updatedAt: now,
    });
    if (args.stockQuantity > 0) {
      await recordStockMovement(ctx, {
        organizationId: args.organizationId,
        entityType: "resource",
        entityId: resourceId,
        type: "IN",
        delta: args.stockQuantity,
        balanceAfter: args.stockQuantity,
        reason: "Initial resource stock",
        referenceType: "resource",
        referenceId: resourceId,
        performedBy: user._id,
        createdAt: now,
      });
    }
    await logAudit(ctx, {
      action: "CREATE_RESOURCE", entityType: "resource", entityId: resourceId,
      performedBy: user._id, organizationId: args.organizationId,
      details: { name, type: args.type, stockQuantity: args.stockQuantity },
    });
    await checkResourceAlert(ctx, resourceId);
    await invalidateAiCache(ctx, args.organizationId);
    return resourceId;
  },
});

// Get resource by ID
export const getResource = query({
  args: { id: v.id("resources") },
  handler: async (ctx, args) => {
    const { doc } = await requireOrgDoc(ctx, "resources", args.id, "Resource");
    return doc;
  },
});

// List resources by organization
export const listResources = query({
  args: {
    organizationId: v.id("organizations"),
    type: v.optional(typeValidator),
  },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId);
    let resources = await ctx.db
      .query("resources")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .collect();
    if (args.type) {
      resources = resources.filter((resource) => resource.type === args.type);
    }
    return resources;
  },
});

// Update resource (Admin / Manager)
export const updateResource = mutation({
  args: {
    id: v.id("resources"),
    name: v.optional(v.string()),
    type: v.optional(typeValidator),
    barcode: v.optional(v.string()),
    stockQuantity: v.optional(v.number()),
    unit: v.optional(v.string()),
    unitCost: v.optional(v.number()),
    minStockThreshold: v.optional(v.number()),
    reorderQuantity: v.optional(v.number()),
    supplierId: v.optional(v.id("suppliers")),
  },
  handler: async (ctx, args) => {
    const { doc: resource, user } = await requireOrgDoc(ctx, "resources", args.id, "Resource", MANAGE_ROLES);
    const updates: {
      name?: string;
      type?: typeof resource.type;
      barcode?: string;
      stockQuantity?: number;
      unit?: string;
      unitCost?: number;
      minStockThreshold?: number;
      reorderQuantity?: number;
      supplierId?: typeof resource.supplierId;
      updatedAt: number;
    } = { updatedAt: Date.now() };

    if (args.name !== undefined) updates.name = cleanName(args.name);
    if (args.type !== undefined) updates.type = args.type;
    if (args.barcode !== undefined) updates.barcode = args.barcode.trim() || undefined;
    if (args.unit !== undefined) updates.unit = args.unit.trim() || undefined;
    if (args.unitCost !== undefined) {
      if (!Number.isFinite(args.unitCost) || args.unitCost < 0) {
        throw new ConvexError("Unit cost cannot be negative");
      }
      updates.unitCost = args.unitCost;
    }
    if (args.supplierId !== undefined) {
      const sup = await ctx.db.get(args.supplierId);
      if (!sup || sup.organizationId !== resource.organizationId) {
        throw new ConvexError("Supplier not found");
      }
      updates.supplierId = args.supplierId;
    }
    if (args.minStockThreshold !== undefined) {
      if (!Number.isFinite(args.minStockThreshold) || args.minStockThreshold < 0) {
        throw new ConvexError("Minimum stock threshold cannot be negative");
      }
      updates.minStockThreshold = args.minStockThreshold;
    }
    if (args.reorderQuantity !== undefined) {
      if (!Number.isFinite(args.reorderQuantity) || args.reorderQuantity < 0) {
        throw new ConvexError("Reorder quantity cannot be negative");
      }
      updates.reorderQuantity = args.reorderQuantity;
    }
    if (args.stockQuantity !== undefined) {
      checkStock(args.stockQuantity);
      updates.stockQuantity = args.stockQuantity;
    }

    await ctx.db.patch(args.id, updates);
    await logAudit(ctx, {
      action: "UPDATE_RESOURCE", entityType: "resource", entityId: args.id,
      performedBy: user._id, organizationId: resource.organizationId,
      details: { ...updates, updatedAt: undefined, previousStock: resource.stockQuantity },
    });
    await checkResourceAlert(ctx, args.id);
    await invalidateAiCache(ctx, resource.organizationId);
    return args.id;
  },
});

// Adjust stock by a delta (any member — restocking / manual usage)
export const adjustStock = mutation({
  args: {
    id: v.id("resources"),
    delta: v.number(),
  },
  handler: async (ctx, args) => {
    const { doc: resource, user } = await requireOrgDoc(ctx, "resources", args.id, "Resource", ALL_ROLES);
    if (!Number.isFinite(args.delta) || args.delta === 0) {
      throw new ConvexError("Adjustment must be a non-zero number");
    }
    const newStock = await applyResourceStockChange(ctx, {
      resourceId: args.id,
      delta: args.delta,
      type: "ADJUST",
      reason: args.delta > 0 ? "Manual restock" : "Manual stock deduction",
      performedBy: user._id,
      referenceType: "resource",
      referenceId: args.id,
    });
    await logAudit(ctx, {
      action: args.delta > 0 ? "RESTOCK_RESOURCE" : "DEDUCT_RESOURCE", entityType: "resource", entityId: args.id,
      performedBy: user._id, organizationId: resource.organizationId,
      details: { delta: args.delta, from: resource.stockQuantity, to: newStock },
    });
    await checkResourceAlert(ctx, args.id);
    await invalidateAiCache(ctx, resource.organizationId);
    return args.id;
  },
});

// Delete resource (Admin / Manager). Blocked while linked to crops.
export const deleteResource = mutation({
  args: { id: v.id("resources") },
  handler: async (ctx, args) => {
    const { doc: resource, user } = await requireOrgDoc(ctx, "resources", args.id, "Resource", MANAGE_ROLES);
    await enforceRateLimit(ctx, user._id, "delete_resource");
    const itemLink = await ctx.db
      .query("itemResources")
      .withIndex("by_resource", (q) => q.eq("resourceId", args.id))
      .first();
    const cropLink = itemLink
      ? null
      : await ctx.db
          .query("cropResources")
          .withIndex("by_resource", (q) => q.eq("resourceId", args.id))
          .first();
    if (itemLink || cropLink) {
      throw new ConvexError(`Cannot delete "${resource.name}": it is linked to items. Unlink it first.`);
    }

    await ctx.db.delete(args.id);
    await logAudit(ctx, {
      action: "DELETE_RESOURCE", entityType: "resource", entityId: args.id,
      performedBy: user._id, organizationId: resource.organizationId, details: { name: resource.name },
    });
    await invalidateAiCache(ctx, resource.organizationId);
    return args.id;
  },
});

// Link resource to crop (Admin / Manager). Re-linking updates the quantity.
export const linkResourceToCrop = mutation({
  args: {
    cropId: v.id("crops"),
    resourceId: v.id("resources"),
    requiredQuantity: v.number(),
  },
  handler: async (ctx, args) => {
    if (!Number.isFinite(args.requiredQuantity) || args.requiredQuantity <= 0) {
      throw new ConvexError("Required quantity must be greater than 0");
    }
    const { doc: crop, user } = await requireOrgDoc(ctx, "crops", args.cropId, "Crop", MANAGE_ROLES);
    const resource = await ctx.db.get(args.resourceId);
    if (!resource || resource.organizationId !== crop.organizationId) {
      throw new ConvexError("Resource not found");
    }

    const existing = await ctx.db
      .query("cropResources")
      .withIndex("by_crop", (q) => q.eq("cropId", args.cropId))
      .collect();
    const alreadyLinked = existing.find((link) => link.resourceId === args.resourceId);

    let linkId = alreadyLinked?._id;
    if (alreadyLinked) {
      await ctx.db.patch(alreadyLinked._id, { requiredQuantity: args.requiredQuantity });
    } else {
      linkId = await ctx.db.insert("cropResources", {
        cropId: args.cropId,
        resourceId: args.resourceId,
        requiredQuantity: args.requiredQuantity,
        createdAt: Date.now(),
      });
    }
    await logAudit(ctx, {
      action: "LINK_RESOURCE", entityType: "crop", entityId: args.cropId,
      performedBy: user._id, organizationId: crop.organizationId,
      details: { crop: crop.name, resource: resource.name, requiredQuantity: args.requiredQuantity },
    });
    await invalidateAiCache(ctx, crop.organizationId);
    return linkId!;
  },
});

// Unlink resource from crop (Admin / Manager)
export const unlinkResourceFromCrop = mutation({
  args: {
    cropId: v.id("crops"),
    resourceId: v.id("resources"),
  },
  handler: async (ctx, args) => {
    const { doc: crop, user } = await requireOrgDoc(ctx, "crops", args.cropId, "Crop", MANAGE_ROLES);
    const links = await ctx.db
      .query("cropResources")
      .withIndex("by_crop", (q) => q.eq("cropId", args.cropId))
      .collect();
    const link = links.find((l) => l.resourceId === args.resourceId);
    if (link) {
      await ctx.db.delete(link._id);
      const resource = await ctx.db.get(args.resourceId);
      await logAudit(ctx, {
        action: "UNLINK_RESOURCE", entityType: "crop", entityId: args.cropId,
        performedBy: user._id, organizationId: crop.organizationId,
        details: { crop: crop.name, resource: resource?.name },
      });
      await invalidateAiCache(ctx, crop.organizationId);
    }
    return args.cropId;
  },
});

// Get resources for a crop
export const getResourcesForCrop = query({
  args: { cropId: v.id("crops") },
  handler: async (ctx, args) => {
    await requireOrgDoc(ctx, "crops", args.cropId, "Crop");
    const links = await ctx.db
      .query("cropResources")
      .withIndex("by_crop", (q) => q.eq("cropId", args.cropId))
      .collect();
    return await Promise.all(
      links.map(async (link) => ({
        ...(await ctx.db.get(link.resourceId)),
        requiredQuantity: link.requiredQuantity,
        linkId: link._id,
      }))
    );
  },
});

// Get crops using a resource
export const getCropsForResource = query({
  args: { resourceId: v.id("resources") },
  handler: async (ctx, args) => {
    await requireOrgDoc(ctx, "resources", args.resourceId, "Resource");
    const links = await ctx.db
      .query("cropResources")
      .withIndex("by_resource", (q) => q.eq("resourceId", args.resourceId))
      .collect();
    return await Promise.all(
      links.map(async (link) => ({
        ...(await ctx.db.get(link.cropId)),
        requiredQuantity: link.requiredQuantity,
        linkId: link._id,
      }))
    );
  },
});

// Get resource stock summary
export const getResourceStockSummary = query({
  args: { organizationId: v.id("organizations") },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId);
    const resources = await ctx.db
      .query("resources")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .collect();
    return {
      totalResources: resources.length,
      fertilizers: resources.filter((r) => r.type === "FERTILIZER").length,
      pesticides: resources.filter((r) => r.type === "PESTICIDE").length,
      lowStock: resources.filter((r) => r.stockQuantity < LOW_STOCK_THRESHOLD).length,
    };
  },
});

// List all item-resource links for an organization
export const listItemResources = query({
  args: { organizationId: v.id("organizations") },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId);
    const items = await ctx.db
      .query("items")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .collect();
    const perItem = await Promise.all(
      items.map((item) =>
        ctx.db.query("itemResources").withIndex("by_item", (q) => q.eq("itemId", item._id)).collect()
      )
    );
    return perItem.flat();
  },
});

// Link resource to item (Admin / Manager). Re-linking updates the quantity.
export const linkResourceToItem = mutation({
  args: {
    itemId: v.id("items"),
    resourceId: v.id("resources"),
    requiredQuantity: v.number(),
  },
  handler: async (ctx, args) => {
    if (!Number.isFinite(args.requiredQuantity) || args.requiredQuantity <= 0) {
      throw new ConvexError("Required quantity must be greater than 0");
    }
    const { doc: item, user } = await requireOrgDoc(ctx, "items", args.itemId, "Item", MANAGE_ROLES);
    const resource = await ctx.db.get(args.resourceId);
    if (!resource || resource.organizationId !== item.organizationId) {
      throw new ConvexError("Resource not found");
    }

    const existing = await ctx.db
      .query("itemResources")
      .withIndex("by_item", (q) => q.eq("itemId", args.itemId))
      .collect();
    const alreadyLinked = existing.find((link) => link.resourceId === args.resourceId);

    let linkId = alreadyLinked?._id;
    if (alreadyLinked) {
      await ctx.db.patch(alreadyLinked._id, { requiredQuantity: args.requiredQuantity });
    } else {
      linkId = await ctx.db.insert("itemResources", {
        itemId: args.itemId,
        resourceId: args.resourceId,
        requiredQuantity: args.requiredQuantity,
        createdAt: Date.now(),
      });
    }
    await logAudit(ctx, {
      action: "LINK_RESOURCE",
      entityType: "item",
      entityId: args.itemId,
      performedBy: user._id,
      organizationId: item.organizationId,
      details: { item: item.name, resource: resource.name, requiredQuantity: args.requiredQuantity },
    });
    await invalidateAiCache(ctx, item.organizationId);
    return linkId!;
  },
});

// Unlink resource from item (Admin / Manager)
export const unlinkResourceFromItem = mutation({
  args: {
    itemId: v.id("items"),
    resourceId: v.id("resources"),
  },
  handler: async (ctx, args) => {
    const { doc: item, user } = await requireOrgDoc(ctx, "items", args.itemId, "Item", MANAGE_ROLES);
    const links = await ctx.db
      .query("itemResources")
      .withIndex("by_item", (q) => q.eq("itemId", args.itemId))
      .collect();
    const link = links.find((l) => l.resourceId === args.resourceId);
    if (link) {
      await ctx.db.delete(link._id);
      const resource = await ctx.db.get(args.resourceId);
      await logAudit(ctx, {
        action: "UNLINK_RESOURCE",
        entityType: "item",
        entityId: args.itemId,
        performedBy: user._id,
        organizationId: item.organizationId,
        details: { item: item.name, resource: resource?.name },
      });
      await invalidateAiCache(ctx, item.organizationId);
    }
    return args.itemId;
  },
});

// Get resources for an item
export const getResourcesForItem = query({
  args: { itemId: v.id("items") },
  handler: async (ctx, args) => {
    await requireOrgDoc(ctx, "items", args.itemId, "Item");
    const links = await ctx.db
      .query("itemResources")
      .withIndex("by_item", (q) => q.eq("itemId", args.itemId))
      .collect();
    return await Promise.all(
      links.map(async (link) => ({
        ...(await ctx.db.get(link.resourceId)),
        requiredQuantity: link.requiredQuantity,
        linkId: link._id,
      }))
    );
  },
});

// Get items using a resource
export const getItemsForResource = query({
  args: { resourceId: v.id("resources") },
  handler: async (ctx, args) => {
    await requireOrgDoc(ctx, "resources", args.resourceId, "Resource");
    const links = await ctx.db
      .query("itemResources")
      .withIndex("by_resource", (q) => q.eq("resourceId", args.resourceId))
      .collect();
    return await Promise.all(
      links.map(async (link) => ({
        ...(await ctx.db.get(link.itemId)),
        requiredQuantity: link.requiredQuantity,
        linkId: link._id,
      }))
    );
  },
});

// List all crop-resource links for an organization (compat)
export const listCropResources = query({
  args: { organizationId: v.id("organizations") },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId);
    const crops = await ctx.db
      .query("crops")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .collect();
    const perCrop = await Promise.all(
      crops.map((crop) =>
        ctx.db.query("cropResources").withIndex("by_crop", (q) => q.eq("cropId", crop._id)).collect()
      )
    );
    return perCrop.flat();
  },
});
