import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { ALL_ROLES, requireOrgDoc, requireOrganization, requireWarehouseAccess } from "./lib/auth";
import { enforceRateLimit } from "./lib/rateLimit";
import { checkWarehouseAlert, invalidateAiCache, logAudit } from "./lib/activity";
import { assertBinCapacity, recordStockMovement } from "./lib/stockLedger";

const getItem = async (ctx: QueryCtx, id?: Id<"items">): Promise<Doc<"items"> | null> =>
  id ? await ctx.db.get(id) : null;
const getCrop = async (ctx: QueryCtx, id?: Id<"crops">): Promise<Doc<"crops"> | null> =>
  id ? await ctx.db.get(id) : null;
const getWarehouse = async (ctx: QueryCtx, id?: Id<"warehouses">): Promise<Doc<"warehouses"> | null> =>
  id ? await ctx.db.get(id) : null;
const getUser = async (ctx: QueryCtx, id?: Id<"users">): Promise<Doc<"users"> | null> =>
  id ? await ctx.db.get(id) : null;

export const createTransfer = mutation({
  args: {
    itemId: v.optional(v.id("items")),
    cropId: v.optional(v.id("crops")),
    fromWarehouseId: v.id("warehouses"),
    toWarehouseId: v.id("warehouses"),
    toBinId: v.optional(v.id("storageBins")),
    quantity: v.number(),
    notes: v.optional(v.string()),
    organizationId: v.id("organizations"),
  },
  handler: async (ctx, args) => {
    const user = await requireOrganization(ctx, args.organizationId, ALL_ROLES);
    await enforceRateLimit(ctx, user._id, "allocate");

    if (!args.itemId && !args.cropId) {
      throw new ConvexError("Item or crop ID is required");
    }
    if (!Number.isFinite(args.quantity) || args.quantity <= 0) {
      throw new ConvexError("Transfer quantity must be greater than 0");
    }
    if (args.fromWarehouseId === args.toWarehouseId) {
      throw new ConvexError("Source and destination warehouses must be different");
    }

    const [itemDoc, cropDoc, fromWh, toWh] = await Promise.all([
      getItem(ctx, args.itemId),
      getCrop(ctx, args.cropId),
      ctx.db.get(args.fromWarehouseId),
      ctx.db.get(args.toWarehouseId),
    ]);

    const target = itemDoc ?? cropDoc;
    if (!target || target.organizationId !== args.organizationId) {
      throw new ConvexError("Item not found");
    }
    if (!fromWh || fromWh.organizationId !== args.organizationId) {
      throw new ConvexError("Source warehouse not found");
    }
    if (!toWh || toWh.organizationId !== args.organizationId) {
      throw new ConvexError("Destination warehouse not found");
    }
    await requireWarehouseAccess(ctx, args.organizationId, args.fromWarehouseId, "write");

    const toRemaining = toWh.totalCapacity - toWh.usedCapacity;
    if (toRemaining < args.quantity) {
      throw new ConvexError(
        `Insufficient capacity in ${toWh.name}. Available: ${toRemaining}, Required: ${args.quantity}`
      );
    }
    if (args.toBinId) {
      await assertBinCapacity(ctx, {
        binId: args.toBinId,
        warehouseId: args.toWarehouseId,
        organizationId: args.organizationId,
        additionalQuantity: args.quantity,
      });
    }

    const sourceAllocations = (
      await ctx.db
        .query("allocations")
        .withIndex("by_warehouse", (q) => q.eq("warehouseId", args.fromWarehouseId))
        .collect()
    )
      .filter((a) => (args.itemId ? a.itemId === args.itemId : a.cropId === args.cropId))
      .sort((a, b) => a.createdAt - b.createdAt);

    const availableInSource = sourceAllocations.reduce((s, a) => s + a.allocatedQuantity, 0);
    if (availableInSource < args.quantity) {
      throw new ConvexError(
        `Not enough ${target.name} in ${fromWh.name}. Available: ${availableInSource}, Requested: ${args.quantity}`
      );
    }

    // Deduct from source allocations (oldest first)
    let remainingToDeduct = args.quantity;
    for (const alloc of sourceAllocations) {
      if (remainingToDeduct <= 0) break;
      if (alloc.allocatedQuantity <= remainingToDeduct) {
        remainingToDeduct -= alloc.allocatedQuantity;
        await ctx.db.delete(alloc._id);
      } else {
        await ctx.db.patch(alloc._id, {
          allocatedQuantity: alloc.allocatedQuantity - remainingToDeduct,
        });
        remainingToDeduct = 0;
      }
    }

    const now = Date.now();
    await ctx.db.patch(args.fromWarehouseId, {
      usedCapacity: Math.max(0, fromWh.usedCapacity - args.quantity),
      updatedAt: now,
    });

    const transferId = await ctx.db.insert("transfers", {
      organizationId: args.organizationId,
      itemId: args.itemId,
      cropId: args.cropId,
      fromWarehouseId: args.fromWarehouseId,
      toWarehouseId: args.toWarehouseId,
      toBinId: args.toBinId,
      quantity: args.quantity,
      status: "IN_TRANSIT",
      notes: args.notes?.trim() || undefined,
      createdBy: user._id,
      createdAt: now,
    });

    await recordStockMovement(ctx, {
      organizationId: args.organizationId,
      entityType: args.itemId ? "item" : "crop",
      entityId: (args.itemId ?? args.cropId)!,
      warehouseId: args.fromWarehouseId,
      type: "TRANSFER_OUT",
      delta: -args.quantity,
      balanceAfter: target.quantity,
      reason: `Transfer out from ${fromWh.name} to ${toWh.name}`,
      referenceType: "transfer",
      referenceId: transferId,
      performedBy: user._id,
      createdAt: now,
    });

    await logAudit(ctx, {
      action: "CREATE_TRANSFER",
      entityType: "transfer",
      entityId: transferId,
      performedBy: user._id,
      organizationId: args.organizationId,
      details: {
        itemId: args.itemId,
        cropId: args.cropId,
        fromWarehouseId: args.fromWarehouseId,
        toWarehouseId: args.toWarehouseId,
        quantity: args.quantity,
      },
    });
    await checkWarehouseAlert(ctx, args.fromWarehouseId);
    await invalidateAiCache(ctx, args.organizationId);

    return transferId;
  },
});

export const receiveTransfer = mutation({
  args: {
    id: v.id("transfers"),
    toBinId: v.optional(v.id("storageBins")),
  },
  handler: async (ctx, args) => {
    const { doc: transfer, user } = await requireOrgDoc(ctx, "transfers", args.id, "Transfer", ALL_ROLES);
    if (transfer.status !== "IN_TRANSIT") {
      throw new ConvexError(`Transfer is already ${transfer.status.toLowerCase()}`);
    }

    const toWh = await ctx.db.get(transfer.toWarehouseId);
    if (!toWh || toWh.organizationId !== transfer.organizationId) {
      throw new ConvexError("Destination warehouse not found");
    }
    await requireWarehouseAccess(ctx, transfer.organizationId, transfer.toWarehouseId, "write");

    const remaining = toWh.totalCapacity - toWh.usedCapacity;
    if (remaining < transfer.quantity) {
      throw new ConvexError(
        `Insufficient capacity in ${toWh.name} to receive transfer. Available: ${remaining}, Required: ${transfer.quantity}`
      );
    }

    const targetBinId = args.toBinId ?? transfer.toBinId;
    if (targetBinId) {
      await assertBinCapacity(ctx, {
        binId: targetBinId,
        warehouseId: transfer.toWarehouseId,
        organizationId: transfer.organizationId,
        additionalQuantity: transfer.quantity,
      });
    }

    const now = Date.now();
    await ctx.db.insert("allocations", {
      itemId: transfer.itemId,
      cropId: transfer.cropId,
      warehouseId: transfer.toWarehouseId,
      allocatedQuantity: transfer.quantity,
      binId: targetBinId,
      createdBy: user._id,
      organizationId: transfer.organizationId,
      createdAt: now,
    });

    await ctx.db.patch(transfer.toWarehouseId, {
      usedCapacity: toWh.usedCapacity + transfer.quantity,
      updatedAt: now,
    });

    await ctx.db.patch(transfer._id, {
      status: "RECEIVED",
      toBinId: targetBinId,
      receivedBy: user._id,
      completedAt: now,
    });

    const target = (await getItem(ctx, transfer.itemId)) ?? (await getCrop(ctx, transfer.cropId));
    await recordStockMovement(ctx, {
      organizationId: transfer.organizationId,
      entityType: transfer.itemId ? "item" : "crop",
      entityId: (transfer.itemId ?? transfer.cropId)!,
      warehouseId: transfer.toWarehouseId,
      binId: targetBinId,
      type: "TRANSFER_IN",
      delta: transfer.quantity,
      balanceAfter: target?.quantity ?? 0,
      reason: `Transfer received into ${toWh.name}`,
      referenceType: "transfer",
      referenceId: transfer._id,
      performedBy: user._id,
      createdAt: now,
    });

    await logAudit(ctx, {
      action: "RECEIVE_TRANSFER",
      entityType: "transfer",
      entityId: transfer._id,
      performedBy: user._id,
      organizationId: transfer.organizationId,
      details: { toWarehouseId: transfer.toWarehouseId, quantity: transfer.quantity },
    });
    await checkWarehouseAlert(ctx, transfer.toWarehouseId);
    await invalidateAiCache(ctx, transfer.organizationId);

    return transfer._id;
  },
});

export const cancelTransfer = mutation({
  args: { id: v.id("transfers") },
  handler: async (ctx, args) => {
    const { doc: transfer, user } = await requireOrgDoc(ctx, "transfers", args.id, "Transfer", ALL_ROLES);
    if (transfer.status !== "IN_TRANSIT") {
      throw new ConvexError(`Transfer is already ${transfer.status.toLowerCase()}`);
    }

    const fromWh = await ctx.db.get(transfer.fromWarehouseId);
    if (!fromWh || fromWh.organizationId !== transfer.organizationId) {
      throw new ConvexError("Source warehouse not found");
    }

    const remaining = fromWh.totalCapacity - fromWh.usedCapacity;
    if (remaining < transfer.quantity) {
      throw new ConvexError(
        `Cannot cancel: ${fromWh.name} no longer has ${transfer.quantity} units of free capacity`
      );
    }

    const now = Date.now();
    await ctx.db.insert("allocations", {
      itemId: transfer.itemId,
      cropId: transfer.cropId,
      warehouseId: transfer.fromWarehouseId,
      allocatedQuantity: transfer.quantity,
      createdBy: user._id,
      organizationId: transfer.organizationId,
      createdAt: now,
    });

    await ctx.db.patch(transfer.fromWarehouseId, {
      usedCapacity: fromWh.usedCapacity + transfer.quantity,
      updatedAt: now,
    });

    await ctx.db.patch(transfer._id, {
      status: "CANCELLED",
      completedAt: now,
    });

    const target = (await getItem(ctx, transfer.itemId)) ?? (await getCrop(ctx, transfer.cropId));
    await recordStockMovement(ctx, {
      organizationId: transfer.organizationId,
      entityType: transfer.itemId ? "item" : "crop",
      entityId: (transfer.itemId ?? transfer.cropId)!,
      warehouseId: transfer.fromWarehouseId,
      type: "TRANSFER_IN",
      delta: transfer.quantity,
      balanceAfter: target?.quantity ?? 0,
      reason: `Transfer cancelled, returned to ${fromWh.name}`,
      referenceType: "transfer",
      referenceId: transfer._id,
      performedBy: user._id,
      createdAt: now,
    });

    await logAudit(ctx, {
      action: "CANCEL_TRANSFER",
      entityType: "transfer",
      entityId: transfer._id,
      performedBy: user._id,
      organizationId: transfer.organizationId,
      details: { fromWarehouseId: transfer.fromWarehouseId, quantity: transfer.quantity },
    });
    await checkWarehouseAlert(ctx, transfer.fromWarehouseId);
    await invalidateAiCache(ctx, transfer.organizationId);

    return transfer._id;
  },
});

export const listTransfers = query({
  args: { organizationId: v.id("organizations") },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId);
    const transfers = await ctx.db
      .query("transfers")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .order("desc")
      .collect();

    return await Promise.all(
      transfers.map(async (t) => {
        const [itemDoc, cropDoc, fromWh, toWh, creator] = await Promise.all([
          getItem(ctx, t.itemId),
          getCrop(ctx, t.cropId),
          getWarehouse(ctx, t.fromWarehouseId),
          getWarehouse(ctx, t.toWarehouseId),
          getUser(ctx, t.createdBy),
        ]);
        const name = (itemDoc ?? cropDoc)?.name ?? "Unknown Item";
        return {
          ...t,
          itemName: name,
          cropName: name,
          fromWarehouseName: fromWh?.name ?? "Unknown Warehouse",
          toWarehouseName: toWh?.name ?? "Unknown Warehouse",
          createdByName: creator?.name ?? creator?.email ?? "Unknown",
        };
      })
    );
  },
});
