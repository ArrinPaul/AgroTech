import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { ALL_ROLES, MANAGE_ROLES, requireOrgDoc, requireOrganization } from "./lib/auth";
import { checkResourceAlert, invalidateAiCache, logAudit } from "./lib/activity";

const getResource = async (ctx: QueryCtx, id?: Id<"resources">): Promise<Doc<"resources"> | null> =>
  id ? await ctx.db.get(id) : null;
const getSupplier = async (ctx: QueryCtx, id?: Id<"suppliers">): Promise<Doc<"suppliers"> | null> =>
  id ? await ctx.db.get(id) : null;

export const createPurchaseOrder = mutation({
  args: {
    organizationId: v.id("organizations"),
    resourceId: v.id("resources"),
    supplierId: v.optional(v.id("suppliers")),
    quantity: v.number(),
    unitCost: v.optional(v.number()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireOrganization(ctx, args.organizationId, MANAGE_ROLES);
    if (!Number.isFinite(args.quantity) || args.quantity <= 0) {
      throw new ConvexError("Order quantity must be greater than 0");
    }
    if (args.unitCost !== undefined && (!Number.isFinite(args.unitCost) || args.unitCost < 0)) {
      throw new ConvexError("Unit cost cannot be negative");
    }

    const resource = await ctx.db.get(args.resourceId);
    if (!resource || resource.organizationId !== args.organizationId) {
      throw new ConvexError("Resource not found");
    }
    const supplierId = args.supplierId ?? resource.supplierId;
    if (supplierId) {
      const sup = await ctx.db.get(supplierId);
      if (!sup || sup.organizationId !== args.organizationId) {
        throw new ConvexError("Supplier not found");
      }
    }

    const poId = await ctx.db.insert("purchaseOrders", {
      organizationId: args.organizationId,
      resourceId: args.resourceId,
      supplierId,
      quantity: args.quantity,
      unitCost: args.unitCost ?? resource.unitCost,
      status: "DRAFT",
      notes: args.notes?.trim() || undefined,
      createdBy: user._id,
      createdAt: Date.now(),
    });

    await logAudit(ctx, {
      action: "CREATE_PURCHASE_ORDER",
      entityType: "purchaseOrder",
      entityId: poId,
      performedBy: user._id,
      organizationId: args.organizationId,
      details: { resourceId: args.resourceId, quantity: args.quantity },
    });

    return poId;
  },
});

export const markOrdered = mutation({
  args: { id: v.id("purchaseOrders") },
  handler: async (ctx, args) => {
    const { doc: po, user } = await requireOrgDoc(ctx, "purchaseOrders", args.id, "Purchase order", MANAGE_ROLES);
    if (po.status !== "DRAFT") {
      throw new ConvexError(`Purchase order is already ${po.status.toLowerCase()}`);
    }
    await ctx.db.patch(po._id, { status: "ORDERED" });
    await logAudit(ctx, {
      action: "MARK_PO_ORDERED",
      entityType: "purchaseOrder",
      entityId: po._id,
      performedBy: user._id,
      organizationId: po.organizationId,
      details: { quantity: po.quantity },
    });
    return po._id;
  },
});

export const receivePurchaseOrder = mutation({
  args: { id: v.id("purchaseOrders") },
  handler: async (ctx, args) => {
    const { doc: po, user } = await requireOrgDoc(ctx, "purchaseOrders", args.id, "Purchase order", ALL_ROLES);
    if (po.status !== "DRAFT" && po.status !== "ORDERED") {
      throw new ConvexError(`Purchase order is already ${po.status.toLowerCase()}`);
    }
    const resource = await ctx.db.get(po.resourceId);
    if (!resource || resource.organizationId !== po.organizationId) {
      throw new ConvexError("Resource not found");
    }

    const now = Date.now();
    await ctx.db.patch(resource._id, {
      stockQuantity: resource.stockQuantity + po.quantity,
      updatedAt: now,
    });
    await ctx.db.patch(po._id, {
      status: "RECEIVED",
      receivedBy: user._id,
      completedAt: now,
    });

    await logAudit(ctx, {
      action: "RECEIVE_PURCHASE_ORDER",
      entityType: "purchaseOrder",
      entityId: po._id,
      performedBy: user._id,
      organizationId: po.organizationId,
      details: { resourceId: resource._id, quantity: po.quantity, newStock: resource.stockQuantity + po.quantity },
    });
    await checkResourceAlert(ctx, resource._id);
    await invalidateAiCache(ctx, po.organizationId);
    return po._id;
  },
});

export const cancelPurchaseOrder = mutation({
  args: { id: v.id("purchaseOrders") },
  handler: async (ctx, args) => {
    const { doc: po, user } = await requireOrgDoc(ctx, "purchaseOrders", args.id, "Purchase order", MANAGE_ROLES);
    if (po.status === "RECEIVED" || po.status === "CANCELLED") {
      throw new ConvexError(`Cannot cancel a ${po.status.toLowerCase()} purchase order`);
    }
    await ctx.db.patch(po._id, { status: "CANCELLED", completedAt: Date.now() });
    await logAudit(ctx, {
      action: "CANCEL_PURCHASE_ORDER",
      entityType: "purchaseOrder",
      entityId: po._id,
      performedBy: user._id,
      organizationId: po.organizationId,
    });
    return po._id;
  },
});

export const listPurchaseOrders = query({
  args: { organizationId: v.id("organizations") },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId);
    const pos = await ctx.db
      .query("purchaseOrders")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .order("desc")
      .collect();

    return await Promise.all(
      pos.map(async (po) => {
        const [resource, supplier] = await Promise.all([
          getResource(ctx, po.resourceId),
          getSupplier(ctx, po.supplierId),
        ]);
        return {
          ...po,
          resourceName: resource?.name ?? "Unknown Resource",
          resourceUnit: resource?.unit,
          supplierName: supplier?.name,
        };
      })
    );
  },
});
