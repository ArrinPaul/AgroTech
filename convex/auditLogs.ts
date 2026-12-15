import { v } from "convex/values";
import { query } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { requireOrganization, requireUser } from "./lib/auth";

async function withUserNames(ctx: QueryCtx, logs: Doc<"auditLogs">[]) {
  const cache = new Map<string, Doc<"users"> | null>();
  return await Promise.all(
    logs.map(async (log) => {
      if (!cache.has(log.performedBy)) cache.set(log.performedBy, await ctx.db.get(log.performedBy));
      const user = cache.get(log.performedBy);
      return {
        ...log,
        performedByName: user?.name || "Unknown",
        performedByEmail: user?.email || "Unknown",
      };
    })
  );
}

// List audit logs (newest first)
export const listAuditLogs = query({
  args: {
    organizationId: v.id("organizations"),
    entityType: v.optional(v.string()),
    performedBy: v.optional(v.id("users")),
    startDate: v.optional(v.number()),
    endDate: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId);
    let logs = await ctx.db
      .query("auditLogs")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .order("desc")
      .collect();

    if (args.entityType) logs = logs.filter((log) => log.entityType === args.entityType);
    if (args.performedBy) logs = logs.filter((log) => log.performedBy === args.performedBy);
    if (args.startDate !== undefined) logs = logs.filter((log) => log.timestamp >= args.startDate!);
    if (args.endDate !== undefined) logs = logs.filter((log) => log.timestamp <= args.endDate!);

    const enriched = await withUserNames(ctx, logs);
    enriched.sort((a, b) => b.timestamp - a.timestamp);
    return enriched;
  },
});

// Logs for a specific entity
export const getLogsForEntity = query({
  args: { entityType: v.string(), entityId: v.string() },
  handler: async (ctx, args) => {
    const me = await requireUser(ctx);
    const logs = (
      await ctx.db
        .query("auditLogs")
        .withIndex("by_entity", (q) => q.eq("entityType", args.entityType).eq("entityId", args.entityId))
        .collect()
    ).filter((l) => l.organizationId === me.organizationId);
    const enriched = await withUserNames(ctx, logs);
    enriched.sort((a, b) => b.timestamp - a.timestamp);
    return enriched;
  },
});

// Logs by user (same organization only)
export const getLogsByUser = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    const me = await requireUser(ctx);
    const logs = (
      await ctx.db
        .query("auditLogs")
        .withIndex("by_user", (q) => q.eq("performedBy", args.userId))
        .collect()
    ).filter((l) => l.organizationId === me.organizationId);
    logs.sort((a, b) => b.timestamp - a.timestamp);
    return logs;
  },
});

// Recent activity
export const getRecentActivity = query({
  args: { organizationId: v.id("organizations"), limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId);
    const logs = await ctx.db
      .query("auditLogs")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .order("desc")
      .take(Math.min(Math.max(args.limit ?? 10, 1), 100));
    const enriched = await withUserNames(ctx, logs);
    enriched.sort((a, b) => b.timestamp - a.timestamp);
    return enriched;
  },
});
