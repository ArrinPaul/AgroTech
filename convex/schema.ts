import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { industryValidator, itemStatusValidator, resourceTypeValidator } from "./lib/domain";

export default defineSchema({
  // Users table - synced from Clerk
  users: defineTable({
    clerkId: v.string(),
    email: v.string(),
    name: v.optional(v.string()),
    role: v.union(v.literal("ADMIN"), v.literal("MANAGER"), v.literal("OPERATOR")),
    organizationId: v.optional(v.id("organizations")),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_clerk_id", ["clerkId"])
    .index("by_email", ["email"])
    .index("by_organization", ["organizationId"]),

  // Organizations table
  organizations: defineTable({
    name: v.string(),
    industry: v.optional(industryValidator),
    capacityWarningPct: v.optional(v.number()),
    capacityCriticalPct: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  }),

  // Suppliers table
  suppliers: defineTable({
    name: v.string(),
    contactEmail: v.optional(v.string()),
    phone: v.optional(v.string()),
    leadTimeDays: v.optional(v.number()),
    notes: v.optional(v.string()),
    organizationId: v.id("organizations"),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_organization", ["organizationId"]),

  // Storage bins / zones inside warehouses
  storageBins: defineTable({
    warehouseId: v.id("warehouses"),
    code: v.string(),
    zone: v.optional(v.string()),
    capacity: v.optional(v.number()),
    organizationId: v.id("organizations"),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_organization", ["organizationId"])
    .index("by_warehouse", ["warehouseId"]),

  // Warehouses table
  warehouses: defineTable({
    name: v.string(),
    location: v.string(),
    totalCapacity: v.number(),
    usedCapacity: v.number(),
    organizationId: v.id("organizations"),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_organization", ["organizationId"]),

  // Crops / Inventory items table
  crops: defineTable({
    name: v.string(),
    sku: v.optional(v.string()),
    barcode: v.optional(v.string()),
    category: v.optional(v.string()),
    unit: v.optional(v.string()),
    unitCost: v.optional(v.number()),
    quantity: v.number(),
    status: itemStatusValidator,
    organizationId: v.id("organizations"),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_organization", ["organizationId"])
    .index("by_status", ["status"]),

  // Resources / Supplies table
  resources: defineTable({
    name: v.string(),
    type: resourceTypeValidator,
    barcode: v.optional(v.string()),
    stockQuantity: v.number(),
    unit: v.optional(v.string()),
    unitCost: v.optional(v.number()),
    minStockThreshold: v.optional(v.number()),
    reorderQuantity: v.optional(v.number()),
    supplierId: v.optional(v.id("suppliers")),
    organizationId: v.id("organizations"),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_organization", ["organizationId"])
    .index("by_type", ["type"]),

  // Crop-Resource linking table
  cropResources: defineTable({
    cropId: v.id("crops"),
    resourceId: v.id("resources"),
    requiredQuantity: v.number(),
    createdAt: v.number(),
  })
    .index("by_crop", ["cropId"])
    .index("by_resource", ["resourceId"]),

  // Allocations table
  allocations: defineTable({
    cropId: v.id("crops"),
    warehouseId: v.id("warehouses"),
    allocatedQuantity: v.number(),
    batchNumber: v.optional(v.string()),
    expiresAt: v.optional(v.number()),
    binId: v.optional(v.id("storageBins")),
    createdBy: v.id("users"),
    organizationId: v.id("organizations"),
    createdAt: v.number(),
  })
    .index("by_organization", ["organizationId"])
    .index("by_warehouse", ["warehouseId"])
    .index("by_crop", ["cropId"]),

  // Warehouse-to-warehouse transfer orders
  transfers: defineTable({
    organizationId: v.id("organizations"),
    cropId: v.id("crops"),
    fromWarehouseId: v.id("warehouses"),
    toWarehouseId: v.id("warehouses"),
    quantity: v.number(),
    status: v.union(v.literal("IN_TRANSIT"), v.literal("RECEIVED"), v.literal("CANCELLED")),
    notes: v.optional(v.string()),
    createdBy: v.id("users"),
    receivedBy: v.optional(v.id("users")),
    createdAt: v.number(),
    completedAt: v.optional(v.number()),
  })
    .index("by_organization", ["organizationId"])
    .index("by_status", ["organizationId", "status"]),

  // Audit logs table
  auditLogs: defineTable({
    action: v.string(),
    entityType: v.string(),
    entityId: v.string(),
    performedBy: v.id("users"),
    organizationId: v.id("organizations"),
    details: v.optional(v.any()),
    timestamp: v.number(),
  })
    .index("by_organization", ["organizationId"])
    .index("by_entity", ["entityType", "entityId"])
    .index("by_user", ["performedBy"]),

  // Resource usage history table (for tracking and predictions)
  resourceUsageHistory: defineTable({
    resourceId: v.id("resources"),
    quantityUsed: v.number(),
    allocationId: v.id("allocations"),
    cropId: v.id("crops"),
    organizationId: v.id("organizations"),
    timestamp: v.number(),
  })
    .index("by_resource", ["resourceId"])
    .index("by_organization", ["organizationId"])
    .index("by_allocation", ["allocationId"])
    .index("by_timestamp", ["timestamp"]),

  // AI calculation cache table
  aiCache: defineTable({
    organizationId: v.id("organizations"),
    cacheKey: v.string(),
    result: v.any(),
    computedAt: v.number(),
    expiresAt: v.number(),
  })
    .index("by_org_key", ["organizationId", "cacheKey"])
    .index("by_expiry", ["expiresAt"]),

  // Push notifications / alerts table  
  alerts: defineTable({
    organizationId: v.id("organizations"),
    userId: v.optional(v.id("users")),
    type: v.union(
      v.literal("CAPACITY_WARNING"),
      v.literal("DEPLETION_ALERT"),
      v.literal("ALLOCATION_COMPLETE"),
      v.literal("CROP_STATUS_CHANGE"),
      v.literal("SYSTEM_ALERT"),
      v.literal("AI_RECOMMENDATION")
    ),
    title: v.string(),
    message: v.string(),
    severity: v.union(v.literal("info"), v.literal("warning"), v.literal("critical")),
    entityType: v.optional(v.string()),
    entityId: v.optional(v.string()),
    read: v.boolean(),
    dismissed: v.boolean(),
    createdAt: v.number(),
  })
    .index("by_organization", ["organizationId"])
    .index("by_user", ["userId"])
    .index("by_read", ["organizationId", "read"]),

  // Purchase orders for resource replenishment
  purchaseOrders: defineTable({
    organizationId: v.id("organizations"),
    resourceId: v.id("resources"),
    supplierId: v.optional(v.id("suppliers")),
    quantity: v.number(),
    unitCost: v.optional(v.number()),
    status: v.union(
      v.literal("DRAFT"),
      v.literal("ORDERED"),
      v.literal("RECEIVED"),
      v.literal("CANCELLED")
    ),
    notes: v.optional(v.string()),
    createdBy: v.id("users"),
    receivedBy: v.optional(v.id("users")),
    createdAt: v.number(),
    completedAt: v.optional(v.number()),
  })
    .index("by_organization", ["organizationId"])
    .index("by_status", ["organizationId", "status"]),

  // Rate limiting table
  rateLimits: defineTable({
    key: v.string(),
    attempts: v.number(),
    windowStart: v.number(),
    windowEnd: v.number(),
  })
    .index("by_key", ["key"]),
});
