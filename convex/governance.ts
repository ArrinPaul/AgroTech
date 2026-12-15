import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { MANAGE_ROLES, requireOrgDoc, requireOrganization } from "./lib/auth";
import { logAudit } from "./lib/activity";

export const softDeleteItem = mutation({
  args: { id: v.id("items") },
  handler: async (ctx, args) => {
    const { doc, user } = await requireOrgDoc(ctx, "items", args.id, "Item", MANAGE_ROLES);
    const alloc = await ctx.db
      .query("allocations")
      .withIndex("by_item", (q) => q.eq("itemId", args.id))
      .first();
    if (alloc) {
      throw new ConvexError(`Cannot soft-delete "${doc.name}": active allocations exist`);
    }
    const now = Date.now();
    await ctx.db.patch(args.id, { deletedAt: now, updatedAt: now });
    await logAudit(ctx, {
      action: "SOFT_DELETE_ITEM",
      entityType: "item",
      entityId: args.id,
      performedBy: user._id,
      organizationId: doc.organizationId,
      details: { name: doc.name },
    });
    return args.id;
  },
});

export const restoreItem = mutation({
  args: { id: v.id("items") },
  handler: async (ctx, args) => {
    const { doc, user } = await requireOrgDoc(ctx, "items", args.id, "Item", MANAGE_ROLES);
    await ctx.db.patch(args.id, { deletedAt: undefined, updatedAt: Date.now() });
    await logAudit(ctx, {
      action: "RESTORE_ITEM",
      entityType: "item",
      entityId: args.id,
      performedBy: user._id,
      organizationId: doc.organizationId,
      details: { name: doc.name },
    });
    return args.id;
  },
});

/** GDPR-style full organization data export (Admin only). */
export const exportOrganizationData = query({
  args: { organizationId: v.id("organizations") },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId, ["ADMIN"]);
    const org = await ctx.db.get(args.organizationId);
    const byOrg = <
      T extends
        | "users"
        | "warehouses"
        | "storageBins"
        | "items"
        | "resources"
        | "allocations"
        | "stockMovements"
        | "transfers"
        | "purchaseOrders"
        | "salesOrders"
        | "cycleCounts"
        | "workOrders"
        | "lots"
        | "suppliers"
        | "alerts"
        | "auditLogs"
    >(
      table: T
    ) =>
      ctx.db
        .query(table)
        .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId as never))
        .collect();

    const [
      users,
      warehouses,
      storageBins,
      items,
      resources,
      allocations,
      stockMovements,
      transfers,
      purchaseOrders,
      salesOrders,
      cycleCounts,
      workOrders,
      lots,
      suppliers,
      alerts,
      auditLogs,
    ] = await Promise.all([
      byOrg("users"),
      byOrg("warehouses"),
      byOrg("storageBins"),
      byOrg("items"),
      byOrg("resources"),
      byOrg("allocations"),
      byOrg("stockMovements"),
      byOrg("transfers"),
      byOrg("purchaseOrders"),
      byOrg("salesOrders"),
      byOrg("cycleCounts"),
      byOrg("workOrders"),
      byOrg("lots"),
      byOrg("suppliers"),
      byOrg("alerts"),
      byOrg("auditLogs"),
    ]);

    return {
      exportedAt: Date.now(),
      organization: org,
      users,
      warehouses,
      storageBins,
      items,
      resources,
      allocations,
      stockMovements,
      transfers,
      purchaseOrders,
      salesOrders,
      cycleCounts,
      workOrders,
      lots,
      suppliers,
      alerts,
      auditLogs,
    };
  },
});

/** Purge expired alerts & notification deliveries older than `retentionDays`. */
export const purgeOrgExpiredRecords = mutation({
  args: {
    organizationId: v.id("organizations"),
    retentionDays: v.number(),
  },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId, ["ADMIN"]);
    if (!Number.isFinite(args.retentionDays) || args.retentionDays < 1) {
      throw new ConvexError("Retention days must be at least 1");
    }
    const cutoff = Date.now() - args.retentionDays * 86400_000;
    const [alerts, deliveries] = await Promise.all([
      ctx.db.query("alerts").withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId)).collect(),
      ctx.db.query("notificationDeliveries").withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId)).collect(),
    ]);

    let deleted = 0;
    for (const a of alerts) {
      if (a.createdAt < cutoff) {
        await ctx.db.delete(a._id);
        deleted++;
      }
    }
    for (const d of deliveries) {
      if (d.createdAt < cutoff) {
        await ctx.db.delete(d._id);
        deleted++;
      }
    }
    return { deleted };
  },
});

/** GDPR-style complete organization deletion (Admin only, requires exact org name confirmation). */
export const gdprDeleteOrganization = mutation({
  args: {
    organizationId: v.id("organizations"),
    confirmName: v.string(),
  },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId, ["ADMIN"]);
    const org = await ctx.db.get(args.organizationId);
    if (!org) throw new ConvexError("Organization not found");
    if (args.confirmName.trim() !== org.name) {
      throw new ConvexError("Organization name confirmation does not match");
    }

    const cycleCounts = await ctx.db
      .query("cycleCounts")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .collect();
    for (const cc of cycleCounts) {
      const lines = await ctx.db
        .query("cycleCountLines")
        .withIndex("by_cycle_count", (q) => q.eq("cycleCountId", cc._id))
        .collect();
      for (const line of lines) await ctx.db.delete(line._id);
    }

    const orgTables = [
      "allocations",
      "transfers",
      "salesOrderLines",
      "salesOrders",
      "cycleCounts",
      "workOrders",
      "purchaseOrders",
      "supplierPriceHistory",
      "lots",
      "stockMovements",
      "resourceUsageHistory",
      "storageBins",
      "warehouses",
      "items",
      "crops",
      "resources",
      "suppliers",
      "customFieldDefinitions",
      "itemCategories",
      "unitDefinitions",
      "alertRules",
      "alerts",
      "notificationDeliveries",
      "apiKeys",
      "webhooks",
      "customRoles",
      "warehousePermissions",
      "auditLogs",
    ] as const;

    for (const table of orgTables) {
      const docs = await ctx.db
        .query(table)
        .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId as never))
        .collect();
      for (const d of docs) {
        await ctx.db.delete(d._id);
      }
    }

    const users = await ctx.db
      .query("users")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .collect();
    for (const u of users) {
      await ctx.db.delete(u._id);
    }

    await ctx.db.delete(args.organizationId);
    return { deletedOrganizationId: args.organizationId };
  },
});
