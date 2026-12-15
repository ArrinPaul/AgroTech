import { v } from "convex/values";
import { internalMutation, query } from "./_generated/server";
import { requireOrgDoc, requireOrganization } from "./lib/auth";

// Track resource usage event (internal; allocations record usage themselves)
export const trackResourceUsage = internalMutation({
  args: {
    resourceId: v.id("resources"),
    quantityUsed: v.number(),
    allocationId: v.id("allocations"),
    cropId: v.id("crops"),
    organizationId: v.id("organizations"),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("resourceUsageHistory", {
      resourceId: args.resourceId,
      quantityUsed: args.quantityUsed,
      allocationId: args.allocationId,
      cropId: args.cropId,
      organizationId: args.organizationId,
      timestamp: Date.now(),
    });
    
    return true;
  },
});

// Get resource usage history for a specific resource
export const getResourceUsageHistory = query({
  args: {
    resourceId: v.id("resources"),
    daysBack: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { doc: resource } = await requireOrgDoc(ctx, "resources", args.resourceId, "Resource");
    const daysBack = args.daysBack || 90;
    const startDate = Date.now() - (daysBack * 86400000);
    
    // Allocations in this resource's organization only
    const allocations = await ctx.db
      .query("allocations")
      .withIndex("by_organization", (q) => q.eq("organizationId", resource.organizationId))
      .collect();
    
    // Filter allocations that used this resource
    const [itemLinks, cropLinks] = await Promise.all([
      ctx.db.query("itemResources").withIndex("by_resource", (q) => q.eq("resourceId", args.resourceId)).collect(),
      ctx.db.query("cropResources").withIndex("by_resource", (q) => q.eq("resourceId", args.resourceId)).collect(),
    ]);
    const linkMap = new Map<string, number>([
      ...cropLinks.map((l): [string, number] => [l.cropId, l.requiredQuantity]),
      ...itemLinks.map((l): [string, number] => [l.itemId, l.requiredQuantity]),
    ]);

    const relevantAllocations = allocations.filter((a) => {
      const targetId = a.itemId ?? a.cropId;
      return targetId !== undefined && linkMap.has(targetId) && a.createdAt >= startDate;
    });

    // Calculate usage from allocations
    const usage = await Promise.all(
      relevantAllocations.map(async (allocation) => {
        const targetId = allocation.itemId ?? allocation.cropId;
        const req = targetId ? linkMap.get(targetId) : undefined;
        const target = allocation.itemId
          ? await ctx.db.get(allocation.itemId)
          : allocation.cropId
            ? await ctx.db.get(allocation.cropId)
            : null;
        return {
          timestamp: allocation.createdAt,
          quantityUsed: req !== undefined ? req * allocation.allocatedQuantity : 0,
          allocationId: allocation._id,
          cropName: target?.name || "Unknown",
        };
      })
    );
    
    return usage.sort((a, b) => a.timestamp - b.timestamp);
  },
});

// Calculate resource depletion prediction with historical data
export const predictResourceDepletion = query({
  args: { 
    resourceId: v.id("resources"),
    lookbackDays: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { doc: resource } = await requireOrgDoc(ctx, "resources", args.resourceId, "Resource");
    
    const lookbackDays = args.lookbackDays || 30;
    const startDate = Date.now() - (lookbackDays * 86400000);
    
    // Get usage history
    const [itemLinks, cropLinks] = await Promise.all([
      ctx.db.query("itemResources").withIndex("by_resource", (q) => q.eq("resourceId", args.resourceId)).collect(),
      ctx.db.query("cropResources").withIndex("by_resource", (q) => q.eq("resourceId", args.resourceId)).collect(),
    ]);
    const linkMap = new Map<string, number>([
      ...cropLinks.map((l): [string, number] => [l.cropId, l.requiredQuantity]),
      ...itemLinks.map((l): [string, number] => [l.itemId, l.requiredQuantity]),
    ]);
    const allocations = await ctx.db
      .query("allocations")
      .withIndex("by_organization", (q) => q.eq("organizationId", resource.organizationId))
      .collect();

    const recentAllocations = allocations.filter((a) => {
      const targetId = a.itemId ?? a.cropId;
      return targetId !== undefined && linkMap.has(targetId) && a.createdAt >= startDate;
    });

    // Calculate total usage
    let totalUsage = 0;
    for (const allocation of recentAllocations) {
      const targetId = allocation.itemId ?? allocation.cropId;
      const req = targetId ? linkMap.get(targetId) : undefined;
      if (req !== undefined) {
        totalUsage += req * allocation.allocatedQuantity;
      }
    }
    
    // Calculate rates
    const days = Math.max(1, (Date.now() - startDate) / 86400000);
    const averageDailyUsage = totalUsage / days;
    const averageWeeklyUsage = averageDailyUsage * 7;
    const averageMonthlyUsage = averageDailyUsage * 30;
    
    // Predict depletion
    const daysUntilDepletion = averageDailyUsage > 0 
      ? Math.floor(resource.stockQuantity / averageDailyUsage) 
      : null;
    
    const depletionDate = daysUntilDepletion !== null
      ? Date.now() + (daysUntilDepletion * 86400000)
      : null;
    
    // Calculate trend (increasing, stable, decreasing usage)
    const midpoint = startDate + ((Date.now() - startDate) / 2);
    const firstHalfAllocations = recentAllocations.filter(a => a.createdAt < midpoint);
    const secondHalfAllocations = recentAllocations.filter(a => a.createdAt >= midpoint);
    
    let firstHalfUsage = 0;
    let secondHalfUsage = 0;
    
    for (const allocation of firstHalfAllocations) {
      const targetId = allocation.itemId ?? allocation.cropId;
      const req = targetId ? linkMap.get(targetId) : undefined;
      if (req !== undefined) firstHalfUsage += req * allocation.allocatedQuantity;
    }

    for (const allocation of secondHalfAllocations) {
      const targetId = allocation.itemId ?? allocation.cropId;
      const req = targetId ? linkMap.get(targetId) : undefined;
      if (req !== undefined) secondHalfUsage += req * allocation.allocatedQuantity;
    }
    
    const trend = secondHalfUsage > firstHalfUsage * 1.1 
      ? "increasing" 
      : secondHalfUsage < firstHalfUsage * 0.9 
        ? "decreasing" 
        : "stable";
    
    // Confidence level based on data points
    const confidence = recentAllocations.length >= 10 
      ? "high" 
      : recentAllocations.length >= 5 
        ? "medium" 
        : "low";
    
    return {
      resourceId: args.resourceId,
      resourceName: resource.name,
      currentStock: resource.stockQuantity,
      averageDailyUsage: Math.round(averageDailyUsage * 100) / 100,
      averageWeeklyUsage: Math.round(averageWeeklyUsage * 100) / 100,
      averageMonthlyUsage: Math.round(averageMonthlyUsage * 100) / 100,
      daysUntilDepletion,
      depletionDate,
      trend,
      confidence,
      dataPoints: recentAllocations.length,
      periodDays: Math.round(days),
      suggestion: daysUntilDepletion !== null && daysUntilDepletion < 7
        ? `Critical: Restock immediately! Only ${daysUntilDepletion} days remaining.`
        : daysUntilDepletion !== null && daysUntilDepletion < 30
          ? `Warning: Restock soon. ${daysUntilDepletion} days remaining.`
          : daysUntilDepletion !== null
            ? `Stock adequate for ${daysUntilDepletion} days.`
            : resource.stockQuantity === 0
              ? "Critical: Out of stock!"
              : "No usage data available for prediction.",
    };
  },
});

// Get depletion predictions for all resources in an organization
export const predictAllResourceDepletions = query({
  args: { organizationId: v.id("organizations") },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId);
    const allocations = await ctx.db
      .query("allocations")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .collect();
    const resources = await ctx.db
      .query("resources")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .collect();
    
    const predictions = await Promise.all(
      resources.map(async (resource) => {
        // Inline prediction logic for efficiency
        const [itemLinks, cropLinks] = await Promise.all([
          ctx.db.query("itemResources").withIndex("by_resource", (q) => q.eq("resourceId", resource._id)).collect(),
          ctx.db.query("cropResources").withIndex("by_resource", (q) => q.eq("resourceId", resource._id)).collect(),
        ]);
        const linkMap = new Map<string, number>([
          ...cropLinks.map((l): [string, number] => [l.cropId, l.requiredQuantity]),
          ...itemLinks.map((l): [string, number] => [l.itemId, l.requiredQuantity]),
        ]);

        const lookbackDays = 30;
        const startDate = Date.now() - (lookbackDays * 86400000);

        const recentAllocations = allocations.filter((a) => {
          const targetId = a.itemId ?? a.cropId;
          return targetId !== undefined && linkMap.has(targetId) && a.createdAt >= startDate;
        });

        let totalUsage = 0;
        for (const allocation of recentAllocations) {
          const targetId = allocation.itemId ?? allocation.cropId;
          const req = targetId ? linkMap.get(targetId) : undefined;
          if (req !== undefined) {
            totalUsage += req * allocation.allocatedQuantity;
          }
        }
        
        const days = Math.max(1, (Date.now() - startDate) / 86400000);
        const averageDailyUsage = totalUsage / days;
        const daysUntilDepletion = averageDailyUsage > 0 
          ? Math.floor(resource.stockQuantity / averageDailyUsage) 
          : null;
        
        return {
          resourceId: resource._id,
          resourceName: resource.name,
          type: resource.type,
          currentStock: resource.stockQuantity,
          averageDailyUsage: Math.round(averageDailyUsage * 100) / 100,
          daysUntilDepletion,
          status: daysUntilDepletion === null
            ? resource.stockQuantity === 0 ? "depleted" : "no-data"
            : daysUntilDepletion < 7
              ? "critical"
              : daysUntilDepletion < 30
                ? "warning"
                : "healthy",
        };
      })
    );
    
    return predictions.sort((a, b) => {
      // Sort by urgency
      const statusPriority: Record<string, number> = {
        depleted: 0,
        critical: 1,
        warning: 2,
        healthy: 3,
        "no-data": 4,
      };
      return (statusPriority[a.status] ?? 5) - (statusPriority[b.status] ?? 5);
    });
  },
});

// Seasonal forecasting model (Phase 4.5)
export const getSeasonalForecast = query({
  args: {
    organizationId: v.id("organizations"),
    cropId: v.optional(v.id("crops")),
  },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId);
    const crops = args.cropId 
      ? [await ctx.db.get(args.cropId)].filter(c => c !== null && c.organizationId === args.organizationId)
      : await Promise.all([
          ctx.db.query("items").withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId)).collect(),
          ctx.db.query("crops").withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId)).collect(),
        ]).then(([orgItems, orgCrops]) => {
          const migratedCropIds = new Set(orgItems.map((i) => i.migratedFromCropId).filter(Boolean));
          return [...orgItems, ...orgCrops.filter((c) => !migratedCropIds.has(c._id))];
        });
    
    const currentMonth = new Date().getMonth(); // 0-11
    
    // Define seasonal patterns (example for different crops)
    const seasonalPatterns: Record<string, number[]> = {
      // Multipliers for each month (Jan-Dec)
      "Wheat": [0.5, 0.7, 1.2, 1.5, 1.3, 0.8, 0.4, 0.3, 0.5, 0.9, 1.1, 0.8],
      "Rice": [0.3, 0.4, 0.6, 0.9, 1.3, 1.5, 1.4, 1.2, 0.9, 0.6, 0.4, 0.3],
      "Corn": [0.4, 0.5, 0.8, 1.1, 1.4, 1.5, 1.3, 1.0, 0.7, 0.5, 0.4, 0.4],
      "Soybean": [0.3, 0.4, 0.5, 0.7, 1.0, 1.3, 1.5, 1.4, 1.1, 0.8, 0.5, 0.4],
      "default": [0.8, 0.8, 0.9, 1.0, 1.1, 1.2, 1.2, 1.1, 1.0, 0.9, 0.8, 0.8],
    };
    
    const forecasts = await Promise.all(
      crops.map(async (crop) => {
        if (!crop) return null;
        
        // Get historical allocations
        const byItem = await ctx.db
          .query("allocations")
          .withIndex("by_item", (q) => q.eq("itemId", crop._id as never))
          .collect();
        const allocations = byItem.length > 0
          ? byItem
          : await ctx.db
              .query("allocations")
              .withIndex("by_crop", (q) => q.eq("cropId", crop._id as never))
              .collect();
        
        // Calculate baseline (last 90 days average)
        const ninetyDaysAgo = Date.now() - (90 * 86400000);
        const recentAllocations = allocations.filter(a => a.createdAt >= ninetyDaysAgo);
        const totalRecent = recentAllocations.reduce((sum, a) => sum + a.allocatedQuantity, 0);
        const avgDailyBaseline = totalRecent / 90;
        
        // Apply seasonal pattern
        const pattern = seasonalPatterns[crop.name] || seasonalPatterns["default"];
        const currentSeasonalMultiplier = pattern[currentMonth];
        
        // Forecast for next 3 months
        const forecasts = [];
        for (let i = 1; i <= 3; i++) {
          const futureMonth = (currentMonth + i) % 12;
          const multiplier = pattern[futureMonth];
          const monthName = new Date(2024, futureMonth, 1).toLocaleString('default', { month: 'long' });
          const forecastedDemand = Math.round(avgDailyBaseline * 30 * multiplier);
          
          forecasts.push({
            month: monthName,
            monthIndex: futureMonth,
            forecastedDemand,
            confidence: recentAllocations.length >= 10 ? "high" : recentAllocations.length >= 5 ? "medium" : "low",
          });
        }
        
        return {
          cropId: crop._id,
          cropName: crop.name,
          currentStock: crop.quantity,
          avgDailyDemand: Math.round(avgDailyBaseline * 100) / 100,
          currentSeasonalMultiplier,
          forecasts,
          dataPoints: recentAllocations.length,
        };
      })
    );
    
    return forecasts.filter(f => f !== null);
  },
});
