export type Role = "ADMIN" | "MANAGER" | "OPERATOR";
export type IndustryProfile = "AGRICULTURE" | "GENERAL" | "RETAIL" | "MANUFACTURING" | "COLD_CHAIN";
export type CropStatus =
  | "PLANTED"
  | "GROWING"
  | "HARVESTED"
  | "STORED"
  | "INBOUND"
  | "IN_PROGRESS"
  | "READY"
  | "DISPATCHED"
  | "QA_HOLD";
export type ResourceType =
  | "FERTILIZER"
  | "PESTICIDE"
  | "RAW_MATERIAL"
  | "COMPONENT"
  | "PACKAGING"
  | "CONSUMABLE"
  | "EQUIPMENT"
  | "REAGENT"
  | "OTHER";
export type SuggestionSeverity = "info" | "warning" | "critical";
export type SuggestionType = "OPTIMIZATION" | "DEPLETION_WARNING" | "RECOMMENDATION" | "FORECAST";

export interface User {
  _id: string;
  clerkId: string;
  email: string;
  name: string;
  role: Role;
  organizationId?: string;
  createdAt: number;
}

export interface CustomDomainConfig {
  terms?: Partial<{
    item: string;
    items: string;
    resource: string;
    resources: string;
    warehouse: string;
    warehouses: string;
    allocation: string;
    allocations: string;
  }>;
  statusLabels?: Record<string, string>;
  resourceTypeLabels?: Record<string, string>;
}

export interface Organization {
  _id: string;
  name: string;
  industry?: IndustryProfile;
  capacityWarningPct?: number;
  capacityCriticalPct?: number;
  locale?: string;
  currency?: string;
  timezone?: string;
  valuationMethod?: "FIFO" | "FEFO" | "WEIGHTED_AVG";
  customDomainConfig?: CustomDomainConfig;
  createdAt: number;
}

export interface Warehouse {
  _id: string;
  name: string;
  location: string;
  totalCapacity: number;
  usedCapacity: number;
  organizationId: string;
  createdAt: number;
}

export interface Crop {
  _id: string;
  name: string;
  sku?: string;
  barcode?: string;
  category?: string;
  categoryId?: string;
  parentItemId?: string;
  variantAttributes?: Record<string, string>;
  unit?: string;
  baseUnitId?: string;
  purchaseUnitId?: string;
  salesUnitId?: string;
  unitCost?: number;
  quantity: number;
  status: CropStatus;
  customFields?: Record<string, string | number | boolean>;
  organizationId: string;
  createdAt: number;
}

export interface Resource {
  _id: string;
  name: string;
  type: ResourceType;
  barcode?: string;
  stockQuantity: number;
  unit?: string;
  baseUnitId?: string;
  purchaseUnitId?: string;
  salesUnitId?: string;
  unitCost?: number;
  minStockThreshold?: number;
  reorderQuantity?: number;
  supplierId?: string;
  organizationId: string;
}

export interface CropResource {
  _id: string;
  itemId?: string;
  cropId?: string;
  resourceId: string;
  requiredQuantity: number;
}

export type Item = Crop;
export type ItemResource = CropResource;

export interface Allocation {
  _id: string;
  itemId?: string;
  cropId?: string;
  warehouseId: string;
  allocatedQuantity: number;
  batchNumber?: string;
  expiresAt?: number;
  binId?: string;
  createdBy: string;
  organizationId: string;
  createdAt: number;
  cropName?: string;
  warehouseName?: string;
  createdByName?: string;
}

export interface AuditLog {
  _id: string;
  action: string;
  entityType: string;
  entityId: string;
  performedBy: string;
  performedByName?: string;
  timestamp: number;
}

export interface Suggestion {
  type: SuggestionType;
  title: string;
  message: string;
  severity: SuggestionSeverity;
  data?: Record<string, unknown>;
}
