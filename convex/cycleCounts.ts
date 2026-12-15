import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { ALL_ROLES, MANAGE_ROLES, requireOrgDoc, requireOrganization } from "./lib/auth";
import { checkResourceAlert, invalidateAiCache, logAudit } from "./lib/activity";
import { applyItemQuantityChange, applyResourceStockChange } from "./lib/stockLedger";

export const listCycleCounts = query({
  args: { organizationId: v.id("organizations") },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId);
    const counts = await ctx.db
      .query("cycleCounts")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .order("desc")
      .collect();

    return await Promise.all(
      counts.map(async (c) => {
        const [wh, lines] = await Promise.all([
          ctx.db.get(c.warehouseId),
          ctx.db.query("cycleCountLines").withIndex("by_cycle_count", (q) => q.eq("cycleCountId", c._id)).collect(),
        ]);
        return { ...c, warehouseName: wh?.name ?? "Unknown", lines };
      })
    );
  },
});

export const createCycleCount = mutation({
  args: {
    organizationId: v.id("organizations"),
    warehouseId: v.id("warehouses"),
    notes: v.optional(v.string()),
    targets: v.array(
      v.object({
        entityType: v.union(v.literal("item"), v.literal("resource")),
        entityId: v.string(),
      })
    ),
  },
  handler: async (ctx, args) => {
    const user = await requireOrganization(ctx, args.organizationId, ALL_ROLES);
    const wh = await ctx.db.get(args.warehouseId);
    if (!wh || wh.organizationId !== args.organizationId) {
      throw new ConvexError("Warehouse not found");
    }
    if (args.targets.length === 0) {
      throw new ConvexError("Select at least one item or resource to count");
    }

    const whAllocations = await ctx.db
      .query("allocations")
      .withIndex("by_warehouse", (q) => q.eq("warehouseId", args.warehouseId))
      .collect();

    const snapshots: { entityType: "item" | "resource"; entityId: string; expectedQuantity: number }[] = [];
    for (const t of args.targets) {
      if (t.entityType === "item") {
        const item = await ctx.db.get(t.entityId as Id<"items">);
        if (!item || item.organizationId !== args.organizationId) {
          throw new ConvexError("Item not found");
        }
        const expected = whAllocations
          .filter((a) => a.itemId === item._id)
          .reduce((s, a) => s + a.allocatedQuantity, 0);
        snapshots.push({ entityType: "item", entityId: item._id, expectedQuantity: expected });
      } else {
        const res = await ctx.db.get(t.entityId as Id<"resources">);
        if (!res || res.organizationId !== args.organizationId) {
          throw new ConvexError("Resource not found");
        }
        snapshots.push({ entityType: "resource", entityId: res._id, expectedQuantity: res.stockQuantity });
      }
    }

    const now = Date.now();
    const cycleCountId = await ctx.db.insert("cycleCounts", {
      organizationId: args.organizationId,
      warehouseId: args.warehouseId,
      status: "OPEN",
      notes: args.notes?.trim() || undefined,
      createdBy: user._id,
      createdAt: now,
      updatedAt: now,
    });

    for (const s of snapshots) {
      await ctx.db.insert("cycleCountLines", {
        organizationId: args.organizationId,
        cycleCountId,
        entityType: s.entityType,
        entityId: s.entityId,
        expectedQuantity: s.expectedQuantity,
      });
    }

    await logAudit(ctx, {
      action: "CREATE_CYCLE_COUNT",
      entityType: "cycleCount",
      entityId: cycleCountId,
      performedBy: user._id,
      organizationId: args.organizationId,
      details: { warehouseId: args.warehouseId, lineCount: snapshots.length },
    });
    return cycleCountId;
  },
});

export const submitCycleCount = mutation({
  args: {
    id: v.id("cycleCounts"),
    counts: v.array(
      v.object({
        lineId: v.id("cycleCountLines"),
        countedQuantity: v.number(),
        reason: v.optional(v.string()),
      })
    ),
  },
  handler: async (ctx, args) => {
    const { doc, user } = await requireOrgDoc(ctx, "cycleCounts", args.id, "Cycle count", ALL_ROLES);
    if (doc.status !== "OPEN") {
      throw new ConvexError(`Cycle count is already ${doc.status.toLowerCase()}`);
    }

    const lines = await ctx.db
      .query("cycleCountLines")
      .withIndex("by_cycle_count", (q) => q.eq("cycleCountId", doc._id))
      .collect();
    const countMap = new Map(args.counts.map((c) => [c.lineId, c]));

    for (const line of lines) {
      const entry = countMap.get(line._id);
      if (!entry) {
        throw new ConvexError("Every cycle count line must have a counted quantity");
      }
      if (!Number.isFinite(entry.countedQuantity) || entry.countedQuantity < 0) {
        throw new ConvexError("Counted quantity cannot be negative");
      }
      await ctx.db.patch(line._id, {
        countedQuantity: entry.countedQuantity,
        variance: entry.countedQuantity - line.expectedQuantity,
        reason: entry.reason?.trim() || undefined,
      });
    }

    await ctx.db.patch(doc._id, { status: "SUBMITTED", updatedAt: Date.now() });
    await logAudit(ctx, {
      action: "SUBMIT_CYCLE_COUNT",
      entityType: "cycleCount",
      entityId: doc._id,
      performedBy: user._id,
      organizationId: doc.organizationId,
    });
    return doc._id;
  },
});

export const approveCycleCount = mutation({
  args: { id: v.id("cycleCounts") },
  handler: async (ctx, args) => {
    const { doc, user } = await requireOrgDoc(ctx, "cycleCounts", args.id, "Cycle count", MANAGE_ROLES);
    if (doc.status !== "SUBMITTED") {
      throw new ConvexError(`Cannot approve cycle count in ${doc.status} status`);
    }

    const lines = await ctx.db
      .query("cycleCountLines")
      .withIndex("by_cycle_count", (q) => q.eq("cycleCountId", doc._id))
      .collect();

    const now = Date.now();
    for (const line of lines) {
      const variance = line.variance ?? 0;
      if (variance === 0) continue;

      if (line.entityType === "item") {
        await applyItemQuantityChange(ctx, {
          itemId: line.entityId as Id<"items">,
          delta: variance,
          type: "ADJUST",
          reason: line.reason || "Cycle count adjustment",
          performedBy: user._id,
          referenceType: "cycleCount",
          referenceId: doc._id,
          warehouseId: doc.warehouseId,
          now,
        });
      } else {
        await applyResourceStockChange(ctx, {
          resourceId: line.entityId as Id<"resources">,
          delta: variance,
          type: "ADJUST",
          reason: line.reason || "Cycle count adjustment",
          performedBy: user._id,
          referenceType: "cycleCount",
          referenceId: doc._id,
          warehouseId: doc.warehouseId,
          now,
        });
        await checkResourceAlert(ctx, line.entityId as Id<"resources">);
      }
    }

    await ctx.db.patch(doc._id, {
      status: "APPROVED",
      reviewedBy: user._id,
      reviewedAt: now,
      updatedAt: now,
    });
    await invalidateAiCache(ctx, doc.organizationId);
    await logAudit(ctx, {
      action: "APPROVE_CYCLE_COUNT",
      entityType: "cycleCount",
      entityId: doc._id,
      performedBy: user._id,
      organizationId: doc.organizationId,
    });
    return doc._id;
  },
});

export const rejectCycleCount = mutation({
  args: { id: v.id("cycleCounts") },
  handler: async (ctx, args) => {
    const { doc, user } = await requireOrgDoc(ctx, "cycleCounts", args.id, "Cycle count", MANAGE_ROLES);
    if (doc.status !== "SUBMITTED" && doc.status !== "OPEN") {
      throw new ConvexError(`Cannot reject cycle count in ${doc.status} status`);
    }
    const now = Date.now();
    await ctx.db.patch(doc._id, {
      status: "REJECTED",
      reviewedBy: user._id,
      reviewedAt: now,
      updatedAt: now,
    });
    await logAudit(ctx, {
      action: "REJECT_CYCLE_COUNT",
      entityType: "cycleCount",
      entityId: doc._id,
      performedBy: user._id,
      organizationId: doc.organizationId,
    });
    return doc._id;
  },
});
