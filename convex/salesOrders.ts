import { ConvexError, v } from "convex/values";
import type { QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { MANAGE_ROLES } from "./lib/auth";
import { orgMutation, orgQuery } from "./lib/orgFunctions";
import { checkWarehouseAlert, invalidateAiCache, logAudit } from "./lib/activity";
import { applyItemQuantityChange } from "./lib/stockLedger";
import { customFieldValuesValidator, validateCustomFields } from "./customFields";

async function getReservedQuantity(
  ctx: QueryCtx,
  organizationId: Id<"organizations">,
  itemId: Id<"items">,
  warehouseId: Id<"warehouses">,
  excludeOrderId?: Id<"salesOrders">
) {
  const [reservedOrders, pickedOrders] = await Promise.all([
    ctx.db
      .query("salesOrders")
      .withIndex("by_status", (q) => q.eq("organizationId", organizationId).eq("status", "RESERVED"))
      .collect(),
    ctx.db
      .query("salesOrders")
      .withIndex("by_status", (q) => q.eq("organizationId", organizationId).eq("status", "PICKED"))
      .collect(),
  ]);
  const activeOrderIds = new Set(
    [...reservedOrders, ...pickedOrders]
      .filter((o) => o._id !== excludeOrderId)
      .map((o) => o._id)
  );
  if (activeOrderIds.size === 0) return 0;

  const lines = await ctx.db
    .query("salesOrderLines")
    .withIndex("by_organization", (q) => q.eq("organizationId", organizationId))
    .collect();
  return lines
    .filter((l) => activeOrderIds.has(l.salesOrderId) && l.itemId === itemId && l.warehouseId === warehouseId)
    .reduce((sum, l) => sum + l.quantity, 0);
}

export const listSalesOrders = orgQuery({
  args: { organizationId: v.id("organizations") },
  handler: async (ctx, args) => {
    const orders = await ctx.db
      .query("salesOrders")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .order("desc")
      .collect();

    return await Promise.all(
      orders.map(async (order) => {
        const lines = await ctx.db
          .query("salesOrderLines")
          .withIndex("by_order", (q) => q.eq("salesOrderId", order._id))
          .collect();
        const enrichedLines = await Promise.all(
          lines.map(async (l) => {
            const [item, wh, bin] = await Promise.all([
              ctx.db.get(l.itemId),
              ctx.db.get(l.warehouseId),
              l.binId ? ctx.db.get(l.binId) : null,
            ]);
            return {
              ...l,
              itemName: item?.name ?? "Unknown",
              warehouseName: wh?.name ?? "Unknown",
              binCode: bin?.code,
            };
          })
        );
        return { ...order, lines: enrichedLines };
      })
    );
  },
});

export const createSalesOrder = orgMutation({
  args: {
    organizationId: v.id("organizations"),
    orderNumber: v.string(),
    customerName: v.string(),
    customerEmail: v.optional(v.string()),
    notes: v.optional(v.string()),
    customFields: v.optional(customFieldValuesValidator),
    lines: v.array(
      v.object({
        itemId: v.id("items"),
        warehouseId: v.id("warehouses"),
        binId: v.optional(v.id("storageBins")),
        lotId: v.optional(v.id("lots")),
        quantity: v.number(),
      })
    ),
  },
  handler: async (ctx, args) => {
    const orderNumber = args.orderNumber.trim();
    const customerName = args.customerName.trim();
    if (!orderNumber || !customerName) {
      throw new ConvexError("Order number and customer name are required");
    }
    if (args.lines.length === 0) {
      throw new ConvexError("Sales order must have at least one line");
    }

    for (const line of args.lines) {
      if (!Number.isFinite(line.quantity) || line.quantity <= 0) {
        throw new ConvexError("Line quantity must be greater than 0");
      }
      const [item, wh] = await Promise.all([
        ctx.db.get(line.itemId),
        ctx.db.get(line.warehouseId),
      ]);
      if (!item || item.organizationId !== args.organizationId) {
        throw new ConvexError("Item not found");
      }
      if (!wh || wh.organizationId !== args.organizationId) {
        throw new ConvexError("Warehouse not found");
      }
      if (line.binId) {
        const bin = await ctx.db.get(line.binId);
        if (!bin || bin.organizationId !== args.organizationId || bin.warehouseId !== line.warehouseId) {
          throw new ConvexError("Storage bin not found in selected warehouse");
        }
      }
      if (line.lotId) {
        const lot = await ctx.db.get(line.lotId);
        if (!lot || lot.organizationId !== args.organizationId || lot.itemId !== line.itemId) {
          throw new ConvexError("Lot not found for selected item");
        }
      }
    }

    const customFields = await validateCustomFields(ctx, args.organizationId, "salesOrder", args.customFields);
    const now = Date.now();
    const salesOrderId = await ctx.db.insert("salesOrders", {
      organizationId: args.organizationId,
      orderNumber,
      customerName,
      customerEmail: args.customerEmail?.trim() || undefined,
      status: "DRAFT",
      notes: args.notes?.trim() || undefined,
      customFields,
      createdBy: ctx.user._id,
      createdAt: now,
      updatedAt: now,
    });

    for (const line of args.lines) {
      await ctx.db.insert("salesOrderLines", {
        organizationId: args.organizationId,
        salesOrderId,
        itemId: line.itemId,
        warehouseId: line.warehouseId,
        binId: line.binId,
        lotId: line.lotId,
        quantity: line.quantity,
        pickedQuantity: 0,
      });
    }

    await logAudit(ctx, {
      action: "CREATE_SALES_ORDER",
      entityType: "salesOrder",
      entityId: salesOrderId,
      performedBy: ctx.user._id,
      organizationId: args.organizationId,
      details: { orderNumber, customerName, lineCount: args.lines.length },
    });
    return salesOrderId;
  },
});

export const reserveSalesOrder = orgMutation({
  args: { id: v.id("salesOrders") },
  handler: async (ctx, args) => {
    const order = await ctx.getOrgDoc("salesOrders", args.id, "Sales order");
    if (order.status !== "DRAFT") {
      throw new ConvexError(`Cannot reserve order in ${order.status} status`);
    }
    const lines = await ctx.db
      .query("salesOrderLines")
      .withIndex("by_order", (q) => q.eq("salesOrderId", order._id))
      .collect();

    for (const line of lines) {
      const allocs = await ctx.db
        .query("allocations")
        .withIndex("by_warehouse", (q) => q.eq("warehouseId", line.warehouseId))
        .collect();
      const allocated = allocs
        .filter((a) => a.itemId === line.itemId && (!line.lotId || a.lotId === line.lotId))
        .reduce((sum, a) => sum + a.allocatedQuantity, 0);
      const alreadyReserved = await getReservedQuantity(
        ctx,
        order.organizationId,
        line.itemId,
        line.warehouseId,
        order._id
      );
      const available = allocated - alreadyReserved;
      if (available < line.quantity) {
        const item = await ctx.db.get(line.itemId);
        throw new ConvexError(
          `Insufficient available stock for ${item?.name ?? "item"}. Available: ${available}, Requested: ${line.quantity}`
        );
      }
    }

    await ctx.db.patch(order._id, { status: "RESERVED", updatedAt: Date.now() });
    await logAudit(ctx, {
      action: "RESERVE_SALES_ORDER",
      entityType: "salesOrder",
      entityId: order._id,
      performedBy: ctx.user._id,
      organizationId: order.organizationId,
      details: { orderNumber: order.orderNumber },
    });
    return order._id;
  },
});

export const getPickList = orgQuery({
  args: { id: v.id("salesOrders") },
  handler: async (ctx, args) => {
    const order = await ctx.getOrgDoc("salesOrders", args.id, "Sales order");
    const lines = await ctx.db
      .query("salesOrderLines")
      .withIndex("by_order", (q) => q.eq("salesOrderId", order._id))
      .collect();

    const pickItems = await Promise.all(
      lines.map(async (l) => {
        const [item, wh, bin, lot] = await Promise.all([
          ctx.db.get(l.itemId),
          ctx.db.get(l.warehouseId),
          l.binId ? ctx.db.get(l.binId) : null,
          l.lotId ? ctx.db.get(l.lotId) : null,
        ]);
        return {
          lineId: l._id,
          itemId: l.itemId,
          itemName: item?.name ?? "Unknown",
          sku: item?.sku,
          warehouseId: l.warehouseId,
          warehouseName: wh?.name ?? "Unknown",
          binCode: bin?.code ?? "UNASSIGNED",
          lotNumber: lot?.lotNumber,
          quantity: l.quantity,
          pickedQuantity: l.pickedQuantity,
        };
      })
    );

    return pickItems.sort((a, b) =>
      a.warehouseName.localeCompare(b.warehouseName) || a.binCode.localeCompare(b.binCode)
    );
  },
});

export const pickSalesOrder = orgMutation({
  args: { id: v.id("salesOrders") },
  handler: async (ctx, args) => {
    const order = await ctx.getOrgDoc("salesOrders", args.id, "Sales order");
    if (order.status !== "RESERVED") {
      throw new ConvexError(`Cannot pick order in ${order.status} status`);
    }
    const lines = await ctx.db
      .query("salesOrderLines")
      .withIndex("by_order", (q) => q.eq("salesOrderId", order._id))
      .collect();
    for (const line of lines) {
      await ctx.db.patch(line._id, { pickedQuantity: line.quantity });
    }
    await ctx.db.patch(order._id, { status: "PICKED", updatedAt: Date.now() });
    await logAudit(ctx, {
      action: "PICK_SALES_ORDER",
      entityType: "salesOrder",
      entityId: order._id,
      performedBy: ctx.user._id,
      organizationId: order.organizationId,
      details: { orderNumber: order.orderNumber },
    });
    return order._id;
  },
});

export const shipSalesOrder = orgMutation({
  args: { id: v.id("salesOrders") },
  handler: async (ctx, args) => {
    const order = await ctx.getOrgDoc("salesOrders", args.id, "Sales order");
    if (order.status !== "RESERVED" && order.status !== "PICKED") {
      throw new ConvexError(`Cannot ship order in ${order.status} status`);
    }
    const lines = await ctx.db
      .query("salesOrderLines")
      .withIndex("by_order", (q) => q.eq("salesOrderId", order._id))
      .collect();

    const now = Date.now();
    const touchedWarehouses = new Set<Id<"warehouses">>();

    for (const line of lines) {
      const allocs = (
        await ctx.db
          .query("allocations")
          .withIndex("by_warehouse", (q) => q.eq("warehouseId", line.warehouseId))
          .collect()
      )
        .filter((a) => a.itemId === line.itemId && (!line.lotId || a.lotId === line.lotId))
        // FEFO first (expiring soonest), then FIFO
        .sort((a, b) => (a.expiresAt ?? Infinity) - (b.expiresAt ?? Infinity) || a.createdAt - b.createdAt);

      const available = allocs.reduce((s, a) => s + a.allocatedQuantity, 0);
      if (available < line.quantity) {
        throw new ConvexError(`Insufficient allocated stock to ship line item`);
      }

      let remaining = line.quantity;
      for (const alloc of allocs) {
        if (remaining <= 0) break;
        if (alloc.allocatedQuantity <= remaining) {
          remaining -= alloc.allocatedQuantity;
          await ctx.db.delete(alloc._id);
        } else {
          await ctx.db.patch(alloc._id, { allocatedQuantity: alloc.allocatedQuantity - remaining });
          remaining = 0;
        }
      }

      const wh = await ctx.db.get(line.warehouseId);
      if (wh) {
        await ctx.db.patch(line.warehouseId, {
          usedCapacity: Math.max(0, wh.usedCapacity - line.quantity),
          updatedAt: now,
        });
        touchedWarehouses.add(line.warehouseId);
      }

      await applyItemQuantityChange(ctx, {
        itemId: line.itemId,
        delta: -line.quantity,
        type: "OUT",
        reason: `Shipped sales order ${order.orderNumber}`,
        performedBy: ctx.user._id,
        referenceType: "salesOrder",
        referenceId: order._id,
        warehouseId: line.warehouseId,
        binId: line.binId,
        now,
      });
    }

    await ctx.db.patch(order._id, {
      status: "SHIPPED",
      shippedBy: ctx.user._id,
      shippedAt: now,
      updatedAt: now,
    });

    for (const whId of touchedWarehouses) {
      await checkWarehouseAlert(ctx, whId);
    }
    await invalidateAiCache(ctx, order.organizationId);
    await logAudit(ctx, {
      action: "SHIP_SALES_ORDER",
      entityType: "salesOrder",
      entityId: order._id,
      performedBy: ctx.user._id,
      organizationId: order.organizationId,
      details: { orderNumber: order.orderNumber },
    });
    return order._id;
  },
});

export const cancelSalesOrder = orgMutation({
  args: { id: v.id("salesOrders") },
  roles: MANAGE_ROLES,
  handler: async (ctx, args) => {
    const order = await ctx.getOrgDoc("salesOrders", args.id, "Sales order");
    if (order.status === "SHIPPED" || order.status === "CANCELLED") {
      throw new ConvexError(`Cannot cancel order in ${order.status} status`);
    }
    await ctx.db.patch(order._id, { status: "CANCELLED", updatedAt: Date.now() });
    await logAudit(ctx, {
      action: "CANCEL_SALES_ORDER",
      entityType: "salesOrder",
      entityId: order._id,
      performedBy: ctx.user._id,
      organizationId: order.organizationId,
      details: { orderNumber: order.orderNumber },
    });
    return order._id;
  },
});
