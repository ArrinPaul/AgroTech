import { v } from "convex/values";
import { query } from "./_generated/server";
import { requireOrganization } from "./lib/auth";

// Warehouse utilization report
export const getWarehouseReport = query({
  args: {
    organizationId: v.id("organizations"),
    startDate: v.optional(v.number()),
    endDate: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId);
    const warehouses = await ctx.db
      .query("warehouses")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .collect();
    
    const report = await Promise.all(
      warehouses.map(async (warehouse) => {
        // Get allocations for this warehouse
        const allocations = await ctx.db
          .query("allocations")
          .withIndex("by_warehouse", (q) => q.eq("warehouseId", warehouse._id))
          .collect();
        
        // Filter by date range if provided
        const filteredAllocations = allocations.filter((a) => {
          if (args.startDate && a.createdAt < args.startDate) return false;
          if (args.endDate && a.createdAt > args.endDate) return false;
          return true;
        });
        
        const totalAllocations = filteredAllocations.length;
        const totalQuantityAllocated = filteredAllocations.reduce((sum, a) => sum + a.allocatedQuantity, 0);
        const utilizationPercent = warehouse.totalCapacity > 0 
          ? Math.round((warehouse.usedCapacity / warehouse.totalCapacity) * 100) 
          : 0;
        
        return {
          warehouseId: warehouse._id,
          warehouseName: warehouse.name,
          name: warehouse.name,
          location: warehouse.location,
          totalCapacity: warehouse.totalCapacity,
          usedCapacity: warehouse.usedCapacity,
          remainingCapacity: warehouse.totalCapacity - warehouse.usedCapacity,
          utilizationPercent,
          totalAllocations,
          totalQuantityAllocated,
          status: utilizationPercent > 90 ? "critical" : utilizationPercent > 70 ? "warning" : "healthy",
        };
      })
    );
    
    // Summary statistics
    const averageUtilization = Math.round(
      warehouses.reduce((sum, w) => sum + (w.totalCapacity > 0 ? (w.usedCapacity / w.totalCapacity) * 100 : 0), 0) /
        Math.max(warehouses.length, 1)
    );
    const summary = {
      totalWarehouses: warehouses.length,
      activeWarehouses: warehouses.filter((w) => w.usedCapacity > 0).length,
      totalCapacity: warehouses.reduce((sum, w) => sum + w.totalCapacity, 0),
      totalUsed: warehouses.reduce((sum, w) => sum + w.usedCapacity, 0),
      averageUtilization,
      avgUtilization: averageUtilization,
      totalAllocations: report.reduce((sum, r) => sum + r.totalAllocations, 0),
      criticalCount: report.filter(r => r.status === "critical").length,
      warningCount: report.filter(r => r.status === "warning").length,
    };
    
    return {
      summary,
      warehouses: report,
      dateRange: {
        startDate: args.startDate,
        endDate: args.endDate,
      },
      generatedAt: Date.now(),
    };
  },
});

// Allocation activity report
export const getAllocationReport = query({
  args: {
    organizationId: v.id("organizations"),
    groupBy: v.optional(v.union(v.literal("crop"), v.literal("warehouse"), v.literal("date"))),
    startDate: v.optional(v.number()),
    endDate: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId);
    let allocations = await ctx.db
      .query("allocations")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .collect();
    
    // Filter by date range
    allocations = allocations.filter((a) => {
      if (args.startDate && a.createdAt < args.startDate) return false;
      if (args.endDate && a.createdAt > args.endDate) return false;
      return true;
    });
    
    // Enrich with related data
    const enrichedAllocations = await Promise.all(
      allocations.map(async (allocation) => {
        const target = allocation.itemId
          ? await ctx.db.get(allocation.itemId)
          : allocation.cropId
            ? await ctx.db.get(allocation.cropId)
            : null;
        const warehouse = allocation.warehouseId ? await ctx.db.get(allocation.warehouseId) : null;
        const user = allocation.createdBy ? await ctx.db.get(allocation.createdBy) : null;
        
        return {
          allocationId: allocation._id,
          cropName: target?.name || "Unknown",
          warehouseName: warehouse?.name || "Unknown",
          quantity: allocation.allocatedQuantity,
          createdBy: user?.name || "Unknown",
          createdAt: allocation.createdAt,
        };
      })
    );
    
    // Group by crop
    const byCrop: Record<string, { cropName: string; totalQuantity: number; allocationCount: number }> = {};
    for (const allocation of enrichedAllocations) {
      if (!byCrop[allocation.cropName]) {
        byCrop[allocation.cropName] = { cropName: allocation.cropName, totalQuantity: 0, allocationCount: 0 };
      }
      byCrop[allocation.cropName].totalQuantity += allocation.quantity;
      byCrop[allocation.cropName].allocationCount += 1;
    }
    
    // Group by warehouse
    const byWarehouse: Record<string, { warehouseName: string; totalQuantity: number; allocationCount: number }> = {};
    for (const allocation of enrichedAllocations) {
      if (!byWarehouse[allocation.warehouseName]) {
        byWarehouse[allocation.warehouseName] = { warehouseName: allocation.warehouseName, totalQuantity: 0, allocationCount: 0 };
      }
      byWarehouse[allocation.warehouseName].totalQuantity += allocation.quantity;
      byWarehouse[allocation.warehouseName].allocationCount += 1;
    }
    
    // Group by time period (daily)
    const byDate: Record<string, { date: string; count: number; totalQuantity: number }> = {};
    for (const allocation of enrichedAllocations) {
      const date = new Date(allocation.createdAt).toISOString().split('T')[0];
      if (!byDate[date]) {
        byDate[date] = { date, count: 0, totalQuantity: 0 };
      }
      byDate[date].count += 1;
      byDate[date].totalQuantity += allocation.quantity;
    }
    
    const summary = {
      totalAllocations: allocations.length,
      totalQuantity: allocations.reduce((sum, a) => sum + a.allocatedQuantity, 0),
      averageQuantity: allocations.length > 0 
        ? Math.round(allocations.reduce((sum, a) => sum + a.allocatedQuantity, 0) / allocations.length) 
        : 0,
      uniqueCrops: Object.keys(byCrop).length,
      uniqueWarehouses: Object.keys(byWarehouse).length,
    };
    
    // Rows for the selected grouping (what the Reports page charts and exports)
    const groupBy = args.groupBy ?? "crop";
    const groups =
      groupBy === "warehouse"
        ? Object.values(byWarehouse).map((g) => ({ groupKey: g.warehouseName, count: g.allocationCount, totalQuantity: g.totalQuantity }))
        : groupBy === "date"
          ? Object.values(byDate)
              .sort((a, b) => a.date.localeCompare(b.date))
              .map((g) => ({ groupKey: g.date, count: g.count, totalQuantity: g.totalQuantity }))
          : Object.values(byCrop).map((g) => ({ groupKey: g.cropName, count: g.allocationCount, totalQuantity: g.totalQuantity }));

    return {
      summary,
      groupBy,
      groups: groups.map((g) => ({ ...g, avgQuantity: g.count > 0 ? g.totalQuantity / g.count : 0 })),
      allocations: enrichedAllocations,
      byCrop: Object.values(byCrop),
      byWarehouse: Object.values(byWarehouse),
      byDate: Object.values(byDate).sort((a, b) => a.date.localeCompare(b.date)),
      dateRange: {
        startDate: args.startDate,
        endDate: args.endDate,
      },
      generatedAt: Date.now(),
    };
  },
});

// Resource usage report
export const getResourceUsageReport = query({
  args: {
    organizationId: v.id("organizations"),
    startDate: v.optional(v.number()),
    endDate: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId);
    const resources = await ctx.db
      .query("resources")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .collect();
    
    // Get allocations in date range to calculate resource consumption
    let allocations = await ctx.db
      .query("allocations")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .collect();
    
    // Filter by date range
    allocations = allocations.filter((a) => {
      if (args.startDate && a.createdAt < args.startDate) return false;
      if (args.endDate && a.createdAt > args.endDate) return false;
      return true;
    });
    
    const [orgItems, orgCrops] = await Promise.all([
      ctx.db.query("items").withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId)).collect(),
      ctx.db.query("crops").withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId)).collect(),
    ]);
    const cropNames = new Map<string, string>([
      ...orgCrops.map((c): [string, string] => [c._id, c.name]),
      ...orgItems.map((i): [string, string] => [i._id, i.name]),
    ]);

    // Calculate resource consumption per resource
    const resourceUsage = await Promise.all(
      resources.map(async (resource) => {
        const [itemResourceLinks, cropResourceLinks] = await Promise.all([
          ctx.db.query("itemResources").withIndex("by_resource", (q) => q.eq("resourceId", resource._id)).collect(),
          ctx.db.query("cropResources").withIndex("by_resource", (q) => q.eq("resourceId", resource._id)).collect(),
        ]);
        const linkByTarget = new Map<string, number>([
          ...cropResourceLinks.map((l): [string, number] => [l.cropId, l.requiredQuantity]),
          ...itemResourceLinks.map((l): [string, number] => [l.itemId, l.requiredQuantity]),
        ]);
        
        // Calculate consumption from allocations
        let totalConsumed = 0;
        const consumptionByCrop: Record<string, { cropName: string; consumed: number; allocations: number }> = {};
        
        for (const allocation of allocations) {
          const targetId = allocation.itemId ?? allocation.cropId;
          const requiredQuantity = targetId ? linkByTarget.get(targetId) : undefined;
          if (targetId && requiredQuantity !== undefined) {
            const consumed = requiredQuantity * allocation.allocatedQuantity;
            totalConsumed += consumed;
            
            const cropName = cropNames.get(targetId) ?? "Unknown";
            if (!consumptionByCrop[cropName]) {
              consumptionByCrop[cropName] = { cropName, consumed: 0, allocations: 0 };
            }
            consumptionByCrop[cropName].consumed += consumed;
            consumptionByCrop[cropName].allocations += 1;
          }
        }
        
        const daysInRange = args.startDate && args.endDate 
          ? Math.max(1, (args.endDate - args.startDate) / 86400000)
          : 30; // Default to 30 days
        
        const averageDailyUsage = totalConsumed / daysInRange;
        const daysUntilDepletion = resource.stockQuantity > 0 && averageDailyUsage > 0
          ? Math.floor(resource.stockQuantity / averageDailyUsage)
          : null;
        
        return {
          resourceId: resource._id,
          resourceName: resource.name,
          name: resource.name,
          type: resource.type,
          unit: resource.unit,
          currentStock: resource.stockQuantity,
          totalConsumed,
          totalUsed: totalConsumed,
          averageDailyUsage: Math.round(averageDailyUsage * 100) / 100,
          avgDailyUsage: Math.round(averageDailyUsage * 100) / 100,
          daysUntilDepletion,
          status: resource.stockQuantity <= 0
            ? "depleted"
            : daysUntilDepletion !== null && daysUntilDepletion < 7
            ? "critical" 
            : daysUntilDepletion !== null && daysUntilDepletion < 30 
              ? "warning" 
              : resource.stockQuantity === 0 
                ? "depleted" 
                : "healthy",
          consumptionByCrop: Object.values(consumptionByCrop),
        };
      })
    );
    
    const summary = {
      totalResources: resources.length,
      fertilizers: resources.filter(r => r.type === "FERTILIZER").length,
      pesticides: resources.filter(r => r.type === "PESTICIDE").length,
      depleted: resourceUsage.filter(r => r.status === "depleted").length,
      critical: resourceUsage.filter(r => r.status === "critical").length,
      warning: resourceUsage.filter(r => r.status === "warning").length,
      healthy: resourceUsage.filter(r => r.status === "healthy").length,
      totalConsumed: resourceUsage.reduce((sum, r) => sum + r.totalConsumed, 0),
      totalUsed: resourceUsage.reduce((sum, r) => sum + r.totalConsumed, 0),
      totalStock: resources.reduce((sum, r) => sum + r.stockQuantity, 0),
      atRiskCount: resourceUsage.filter((r) => r.status === "critical" || r.status === "depleted").length,
    };
    
    return {
      summary,
      resources: resourceUsage,
      dateRange: {
        startDate: args.startDate,
        endDate: args.endDate,
      },
      generatedAt: Date.now(),
    };
  },
});

// Crop performance report
export const getCropReport = query({
  args: {
    organizationId: v.id("organizations"),
    startDate: v.optional(v.number()),
    endDate: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId);
    const [orgItems, orgCrops] = await Promise.all([
      ctx.db.query("items").withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId)).collect(),
      ctx.db.query("crops").withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId)).collect(),
    ]);
    const migratedCropIds = new Set(orgItems.map((i) => i.migratedFromCropId).filter(Boolean));
    const crops = [
      ...orgItems.map((i) => ({ ...i, isItem: true as const })),
      ...orgCrops.filter((c) => !migratedCropIds.has(c._id)).map((c) => ({ ...c, isItem: false as const })),
    ];
    
    // Get allocations for date range
    let allocations = await ctx.db
      .query("allocations")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .collect();
    
    allocations = allocations.filter((a) => {
      if (args.startDate && a.createdAt < args.startDate) return false;
      if (args.endDate && a.createdAt > args.endDate) return false;
      return true;
    });
    
    const cropPerformance = await Promise.all(
      crops.map(async (crop) => {
        const cropAllocations = allocations.filter((a) => (a.itemId ?? a.cropId) === crop._id);
        const totalAllocated = cropAllocations.reduce((sum, a) => sum + a.allocatedQuantity, 0);
        const allocationCount = cropAllocations.length;
        const averageAllocation = allocationCount > 0 ? Math.round(totalAllocated / allocationCount) : 0;
        
        // Get resource requirements
        const resourceLinks = crop.isItem
          ? await ctx.db.query("itemResources").withIndex("by_item", (q) => q.eq("itemId", crop._id)).collect()
          : await ctx.db.query("cropResources").withIndex("by_crop", (q) => q.eq("cropId", crop._id)).collect();
        
        const resourceRequirements = await Promise.all(
          resourceLinks.map(async (link) => {
            const resource = link.resourceId ? await ctx.db.get(link.resourceId) : null;
            return {
              resourceName: resource?.name || "Unknown",
              requiredPerUnit: link.requiredQuantity,
              totalUsed: link.requiredQuantity * totalAllocated,
            };
          })
        );
        
        return {
          cropId: crop._id,
          cropName: crop.name,
          name: crop.name,
          status: crop.status,
          totalQuantity: crop.quantity,
          totalAllocated,
          remainingQuantity: crop.quantity - totalAllocated,
          allocationCount,
          averageAllocation,
          allocationRate: crop.quantity > 0 ? Math.round((totalAllocated / crop.quantity) * 100) : 0,
          resourceRequirements,
          resourceCount: resourceRequirements.length,
        };
      })
    );
    
    // Group by status
    const byStatus: Record<string, number> = {
      PLANTED: 0,
      GROWING: 0,
      HARVESTED: 0,
      STORED: 0,
    };
    crops.forEach(crop => {
      byStatus[crop.status] = (byStatus[crop.status] || 0) + 1;
    });
    
    const summary = {
      totalCrops: crops.length,
      totalQuantity: crops.reduce((sum, c) => sum + c.quantity, 0),
      totalAllocated: cropPerformance.reduce((sum, c) => sum + c.totalAllocated, 0),
      allocatedCrops: cropPerformance.filter((c) => c.allocationCount > 0).length,
      avgAllocationRate: cropPerformance.length > 0
        ? Math.round(cropPerformance.reduce((sum, c) => sum + c.allocationRate, 0) / cropPerformance.length)
        : 0,
      byStatus,
    };
    
    return {
      summary,
      crops: cropPerformance,
      dateRange: {
        startDate: args.startDate,
        endDate: args.endDate,
      },
      generatedAt: Date.now(),
    };
  },
});

// Comprehensive dashboard summary
export const getDashboardSummary = query({
  args: { organizationId: v.id("organizations") },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId);
    const [warehouses, orgItems, orgCrops, resources, allocations, auditLogs] = await Promise.all([
      ctx.db
        .query("warehouses")
        .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
        .collect(),
      ctx.db
        .query("items")
        .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
        .collect(),
      ctx.db
        .query("crops")
        .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
        .collect(),
      ctx.db
        .query("resources")
        .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
        .collect(),
      ctx.db
        .query("allocations")
        .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
        .collect(),
      ctx.db
        .query("auditLogs")
        .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
        .order("desc")
        .take(10),
    ]);
    const migratedCropIds = new Set(orgItems.map((i) => i.migratedFromCropId).filter(Boolean));
    const crops = [...orgItems, ...orgCrops.filter((c) => !migratedCropIds.has(c._id))];
    
    // Calculate warehouse utilization
    const warehouseUtilization = warehouses.map(w => ({
      id: w._id,
      name: w.name,
      utilization: w.totalCapacity > 0 ? Math.round((w.usedCapacity / w.totalCapacity) * 100) : 0,
    }));
    
    // Allocation trend (last 30 days)
    const thirtyDaysAgo = Date.now() - 30 * 86400000;
    const recentAllocations = allocations.filter(a => a.createdAt >= thirtyDaysAgo);
    
    // Group by day
    const allocationTrend: Record<string, number> = {};
    recentAllocations.forEach(a => {
      const date = new Date(a.createdAt).toISOString().split('T')[0];
      allocationTrend[date] = (allocationTrend[date] || 0) + 1;
    });
    
    // Crop status distribution
    const cropStatusDistribution = {
      PLANTED: crops.filter(c => c.status === "PLANTED").length,
      GROWING: crops.filter(c => c.status === "GROWING").length,
      HARVESTED: crops.filter(c => c.status === "HARVESTED").length,
      STORED: crops.filter(c => c.status === "STORED").length,
    };

    const avgUtilization = warehouses.length > 0
      ? warehouses.reduce((sum, w) => sum + (w.totalCapacity > 0 ? (w.usedCapacity / w.totalCapacity) * 100 : 0), 0) / warehouses.length
      : 0;

    const resourceStatus = {
      inStock: resources.filter(r => r.stockQuantity >= 50).length,
      lowStock: resources.filter(r => r.stockQuantity > 0 && r.stockQuantity < 50).length,
      outOfStock: resources.filter(r => r.stockQuantity <= 0).length,
    };

    return {
      summary: {
        totalWarehouses: warehouses.length,
        totalCrops: crops.length,
        totalAllocations: allocations.length,
        totalResources: resources.length,
        avgUtilization: Math.round(avgUtilization * 10) / 10,
      },
      warehouseUtilization,
      resourceStatus,
      allocationTrend: Object.entries(allocationTrend)
        .map(([date, count]) => ({ date, count }))
        .sort((a, b) => a.date.localeCompare(b.date)),
      cropStatusDistribution,
      recentActivity: auditLogs,
      generatedAt: Date.now(),
    };
  },
});

type ValuationMethod = "FIFO" | "FEFO" | "WEIGHTED_AVG";

function valueFromLayers(
  onHand: number,
  layers: { quantity: number; unitCost: number; sortKey: number }[],
  fallbackUnitCost: number,
  method: ValuationMethod
): { unitCost: number; totalValue: number } {
  if (onHand <= 0) return { unitCost: 0, totalValue: 0 };
  if (layers.length === 0) {
    return {
      unitCost: Math.round(fallbackUnitCost * 100) / 100,
      totalValue: Math.round(onHand * fallbackUnitCost * 100) / 100,
    };
  }

  if (method === "WEIGHTED_AVG") {
    const totalLayerQty = layers.reduce((s, l) => s + l.quantity, 0);
    const totalLayerVal = layers.reduce((s, l) => s + l.quantity * l.unitCost, 0);
    const avgCost = totalLayerQty > 0 ? totalLayerVal / totalLayerQty : fallbackUnitCost;
    return {
      unitCost: Math.round(avgCost * 100) / 100,
      totalValue: Math.round(onHand * avgCost * 100) / 100,
    };
  }

  // FIFO / FEFO: newest/last-remaining layers represent current on-hand stock
  const ordered = [...layers].sort((a, b) => b.sortKey - a.sortKey);
  let remaining = onHand;
  let totalValue = 0;
  for (const layer of ordered) {
    if (remaining <= 0) break;
    const take = Math.min(remaining, layer.quantity);
    totalValue += take * layer.unitCost;
    remaining -= take;
  }
  if (remaining > 0) {
    totalValue += remaining * fallbackUnitCost;
  }
  const effectiveUnit = totalValue / onHand;
  return {
    unitCost: Math.round(effectiveUnit * 100) / 100,
    totalValue: Math.round(totalValue * 100) / 100,
  };
}

/** Inventory valuation report supporting FIFO, FEFO, and WEIGHTED_AVG. */
export const getValuationReport = query({
  args: {
    organizationId: v.id("organizations"),
    method: v.optional(v.union(v.literal("FIFO"), v.literal("FEFO"), v.literal("WEIGHTED_AVG"))),
  },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId);
    const [org, orgItems, orgCrops, resources, allocations, priceHistory] = await Promise.all([
      ctx.db.get(args.organizationId),
      ctx.db.query("items").withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId)).collect(),
      ctx.db.query("crops").withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId)).collect(),
      ctx.db.query("resources").withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId)).collect(),
      ctx.db.query("allocations").withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId)).collect(),
      ctx.db.query("supplierPriceHistory").withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId)).collect(),
    ]);

    const method: ValuationMethod = args.method ?? org?.valuationMethod ?? "FIFO";
    const migratedCropIds = new Set(orgItems.map((i) => i.migratedFromCropId).filter(Boolean));
    const allItems = [...orgItems, ...orgCrops.filter((c) => !migratedCropIds.has(c._id))];

    const itemRows = allItems.map((item) => {
      const unitCost = item.unitCost ?? 0;
      const itemAllocs = allocations.filter((a) => (a.itemId ?? a.cropId) === item._id);
      const layers = itemAllocs.map((a) => ({
        quantity: a.allocatedQuantity,
        unitCost,
        sortKey: method === "FEFO" ? (a.expiresAt ?? a.createdAt) : a.createdAt,
      }));
      const val = valueFromLayers(item.quantity, layers, unitCost, method);
      return {
        itemId: item._id,
        name: item.name,
        quantity: item.quantity,
        unitCost: val.unitCost,
        totalValue: val.totalValue,
      };
    });

    const resourceRows = resources.map((res) => {
      const fallback = res.unitCost ?? 0;
      const layers = priceHistory
        .filter((p) => p.resourceId === res._id)
        .map((p) => ({
          quantity: p.quantity,
          unitCost: p.unitCost,
          sortKey: p.recordedAt,
        }));
      const val = valueFromLayers(res.stockQuantity, layers, fallback, method);
      return {
        resourceId: res._id,
        name: res.name,
        stockQuantity: res.stockQuantity,
        unitCost: val.unitCost,
        totalValue: val.totalValue,
      };
    });

    const totalItemsValue = Math.round(itemRows.reduce((s, r) => s + r.totalValue, 0) * 100) / 100;
    const totalResourcesValue = Math.round(resourceRows.reduce((s, r) => s + r.totalValue, 0) * 100) / 100;

    return {
      method,
      totalItemsValue,
      totalResourcesValue,
      totalInventoryValue: Math.round((totalItemsValue + totalResourcesValue) * 100) / 100,
      items: itemRows,
      resources: resourceRows,
      generatedAt: Date.now(),
    };
  },
});
