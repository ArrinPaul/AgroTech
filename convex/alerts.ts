import { v } from "convex/values";
import { mutation, query, internalMutation } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { requireOrgDoc, requireOrganization } from "./lib/auth";
import { checkResourceAlert, checkWarehouseAlert } from "./lib/activity";

// Alerts are created automatically by allocations, deallocations and stock
// changes (see lib/activity.ts). There is deliberately no public createAlert.

// List alerts for organization (newest first)
export const listAlerts = query({
  args: {
    organizationId: v.id("organizations"),
    unreadOnly: v.optional(v.boolean()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId);
    let alerts = await ctx.db
      .query("alerts")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .order("desc")
      .collect();
    if (args.unreadOnly) alerts = alerts.filter((a) => !a.read && !a.dismissed);
    if (args.limit) alerts = alerts.slice(0, args.limit);
    return alerts;
  },
});

// Unread, undismissed count
export const getUnreadCount = query({
  args: { organizationId: v.id("organizations") },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId);
    const alerts = await ctx.db
      .query("alerts")
      .withIndex("by_read", (q) => q.eq("organizationId", args.organizationId).eq("read", false))
      .collect();
    return alerts.filter((a) => !a.dismissed).length;
  },
});

export const markAsRead = mutation({
  args: { id: v.id("alerts") },
  handler: async (ctx, args) => {
    await requireOrgDoc(ctx, "alerts", args.id, "Alert");
    await ctx.db.patch(args.id, { read: true });
  },
});

export const markAllAsRead = mutation({
  args: { organizationId: v.id("organizations") },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId);
    const unread = await ctx.db
      .query("alerts")
      .withIndex("by_read", (q) => q.eq("organizationId", args.organizationId).eq("read", false))
      .collect();
    for (const alert of unread) await ctx.db.patch(alert._id, { read: true });
    return unread.length;
  },
});

export const dismissAlert = mutation({
  args: { id: v.id("alerts") },
  handler: async (ctx, args) => {
    await requireOrgDoc(ctx, "alerts", args.id, "Alert");
    await ctx.db.patch(args.id, { dismissed: true, read: true });
  },
});

export const deleteAlert = mutation({
  args: { id: v.id("alerts") },
  handler: async (ctx, args) => {
    await requireOrgDoc(ctx, "alerts", args.id, "Alert");
    await ctx.db.delete(args.id);
  },
});

export const clearDismissed = mutation({
  args: { organizationId: v.id("organizations") },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId);
    const alerts = await ctx.db
      .query("alerts")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .collect();
    let deleted = 0;
    for (const alert of alerts) {
      if (alert.dismissed) {
        await ctx.db.delete(alert._id);
        deleted++;
      }
    }
    return deleted;
  },
});

async function scan(ctx: MutationCtx, organizationId: Id<"organizations">) {
  const before = await ctx.db
    .query("alerts")
    .withIndex("by_organization", (q) => q.eq("organizationId", organizationId))
    .collect();
  const warehouses = await ctx.db
    .query("warehouses")
    .withIndex("by_organization", (q) => q.eq("organizationId", organizationId))
    .collect();
  const resources = await ctx.db
    .query("resources")
    .withIndex("by_organization", (q) => q.eq("organizationId", organizationId))
    .collect();
  for (const wh of warehouses) await checkWarehouseAlert(ctx, wh._id);
  for (const res of resources) await checkResourceAlert(ctx, res._id);
  await checkExpiringForOrg(ctx, organizationId);
  const after = await ctx.db
    .query("alerts")
    .withIndex("by_organization", (q) => q.eq("organizationId", organizationId))
    .collect();
  return after.length - before.length;
}

async function checkExpiringForOrg(ctx: MutationCtx, organizationId: Id<"organizations">) {
  const now = Date.now();
  const fourteenDays = 14 * 86400_000;
  const allocations = await ctx.db
    .query("allocations")
    .withIndex("by_organization", (q) => q.eq("organizationId", organizationId))
    .collect();
  const existing = await ctx.db
    .query("alerts")
    .withIndex("by_organization", (q) => q.eq("organizationId", organizationId))
    .collect();

  for (const alloc of allocations) {
    if (!alloc.expiresAt) continue;
    const isExpired = alloc.expiresAt < now;
    const isSoon = alloc.expiresAt <= now + fourteenDays;
    if (!isExpired && !isSoon) continue;

    const severity = isExpired ? "critical" : "warning";
    const already = existing.some(
      (a) => a.type === "SYSTEM_ALERT" && a.entityId === alloc._id && a.severity === severity && !a.dismissed
    );
    if (already) continue;

    const crop = await ctx.db.get(alloc.cropId);
    const label = alloc.batchNumber ? `${crop?.name ?? "Item"} (${alloc.batchNumber})` : crop?.name ?? "Batch";
    await ctx.db.insert("alerts", {
      organizationId,
      type: "SYSTEM_ALERT",
      title: isExpired ? `Expired Batch: ${label}` : `Expiring Soon: ${label}`,
      message: isExpired
        ? `${label} (${alloc.allocatedQuantity} units) expired on ${new Date(alloc.expiresAt).toLocaleDateString()}.`
        : `${label} (${alloc.allocatedQuantity} units) expires on ${new Date(alloc.expiresAt).toLocaleDateString()}.`,
      severity,
      entityType: "allocation",
      entityId: alloc._id,
      read: false,
      dismissed: false,
      createdAt: now,
    });
  }
}

// Re-check every warehouse and resource now (button in the notification panel)
export const scanAlerts = mutation({
  args: { organizationId: v.id("organizations") },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId);
    return await scan(ctx, args.organizationId);
  },
});

// Same check, callable from crons / other server functions
export const checkAndGenerateAlerts = internalMutation({
  args: { organizationId: v.id("organizations") },
  handler: async (ctx, args) => scan(ctx, args.organizationId),
});

export const scanExpiringAllocations = internalMutation({
  handler: async (ctx) => {
    const orgs = await ctx.db.query("organizations").collect();
    for (const org of orgs) {
      await checkExpiringForOrg(ctx, org._id);
    }
  },
});
