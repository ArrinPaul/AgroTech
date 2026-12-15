import type { CropStatus, CustomDomainConfig, IndustryProfile, ResourceType } from "../types";

export interface StatusOption {
  value: CropStatus;
  label: string;
  tone: "accent" | "info" | "warning" | "success" | "danger";
}

export interface ResourceTypeOption {
  value: ResourceType;
  label: string;
}

export interface DomainConfig {
  id: IndustryProfile;
  label: string;
  description: string;
  terms: {
    item: string;
    items: string;
    resource: string;
    resources: string;
    warehouse: string;
    warehouses: string;
    allocation: string;
    allocations: string;
  };
  statuses: StatusOption[];
  resourceTypes: ResourceTypeOption[];
}

export const INDUSTRY_PRESETS: Record<IndustryProfile, DomainConfig> = {
  AGRICULTURE: {
    id: "AGRICULTURE",
    label: "Agriculture & Agribusiness",
    description: "Track crops from planting to harvest, silos/cold storage, fertilizers, and pesticides.",
    terms: {
      item: "Crop",
      items: "Crops",
      resource: "Resource",
      resources: "Resources",
      warehouse: "Warehouse",
      warehouses: "Warehouses",
      allocation: "Allocation",
      allocations: "Allocations",
    },
    statuses: [
      { value: "PLANTED", label: "Planted", tone: "accent" },
      { value: "GROWING", label: "Growing", tone: "info" },
      { value: "HARVESTED", label: "Harvested", tone: "warning" },
      { value: "STORED", label: "Stored", tone: "success" },
    ],
    resourceTypes: [
      { value: "FERTILIZER", label: "Fertilizer" },
      { value: "PESTICIDE", label: "Pesticide" },
      { value: "PACKAGING", label: "Packaging" },
      { value: "EQUIPMENT", label: "Equipment" },
      { value: "OTHER", label: "Other" },
    ],
  },
  GENERAL: {
    id: "GENERAL",
    label: "General Logistics & Warehousing",
    description: "Universal inventory items, multi-warehouse capacity, supplies, and stock allocations.",
    terms: {
      item: "Item",
      items: "Inventory Items",
      resource: "Supply",
      resources: "Supplies",
      warehouse: "Warehouse",
      warehouses: "Warehouses",
      allocation: "Allocation",
      allocations: "Allocations",
    },
    statuses: [
      { value: "INBOUND", label: "Inbound", tone: "accent" },
      { value: "IN_PROGRESS", label: "Processing", tone: "info" },
      { value: "READY", label: "Ready", tone: "warning" },
      { value: "STORED", label: "Stored", tone: "success" },
      { value: "DISPATCHED", label: "Dispatched", tone: "info" },
      { value: "QA_HOLD", label: "QA Hold", tone: "danger" },
    ],
    resourceTypes: [
      { value: "PACKAGING", label: "Packaging" },
      { value: "CONSUMABLE", label: "Consumable" },
      { value: "RAW_MATERIAL", label: "Raw Material" },
      { value: "EQUIPMENT", label: "Equipment" },
      { value: "OTHER", label: "Other" },
    ],
  },
  RETAIL: {
    id: "RETAIL",
    label: "Retail & E-Commerce",
    description: "Manage SKUs, fulfillment centers, packaging supplies, and order stock reservations.",
    terms: {
      item: "Product / SKU",
      items: "Products & SKUs",
      resource: "Supply",
      resources: "Packaging & Supplies",
      warehouse: "Fulfillment Center",
      warehouses: "Fulfillment Centers",
      allocation: "Reservation",
      allocations: "Reservations",
    },
    statuses: [
      { value: "INBOUND", label: "Receiving", tone: "accent" },
      { value: "QA_HOLD", label: "Inspection", tone: "danger" },
      { value: "READY", label: "Sellable", tone: "success" },
      { value: "STORED", label: "Backstock", tone: "info" },
      { value: "DISPATCHED", label: "Shipped", tone: "warning" },
    ],
    resourceTypes: [
      { value: "PACKAGING", label: "Packaging" },
      { value: "CONSUMABLE", label: "Shipping Consumable" },
      { value: "EQUIPMENT", label: "Handling Equipment" },
      { value: "OTHER", label: "Other" },
    ],
  },
  MANUFACTURING: {
    id: "MANUFACTURING",
    label: "Manufacturing & Assembly",
    description: "Track finished goods, bill-of-materials components, raw materials, and plant storage.",
    terms: {
      item: "Assembly / Good",
      items: "Goods & Assemblies",
      resource: "Material",
      resources: "Materials & Components",
      warehouse: "Facility / Store",
      warehouses: "Facilities & Stores",
      allocation: "Work Allocation",
      allocations: "Work Allocations",
    },
    statuses: [
      { value: "INBOUND", label: "Planned", tone: "accent" },
      { value: "IN_PROGRESS", label: "In Production", tone: "info" },
      { value: "QA_HOLD", label: "QA Hold", tone: "danger" },
      { value: "READY", label: "Finished", tone: "warning" },
      { value: "STORED", label: "Warehouse", tone: "success" },
    ],
    resourceTypes: [
      { value: "RAW_MATERIAL", label: "Raw Material" },
      { value: "COMPONENT", label: "Component" },
      { value: "CONSUMABLE", label: "Consumable" },
      { value: "PACKAGING", label: "Packaging" },
      { value: "EQUIPMENT", label: "Tooling / Equipment" },
    ],
  },
  COLD_CHAIN: {
    id: "COLD_CHAIN",
    label: "Cold Chain & Pharma",
    description: "Manage temperature-sensitive batches, reagents, quarantine holds, and cold facilities.",
    terms: {
      item: "Batch / Lot",
      items: "Batches & Lots",
      resource: "Reagent / Supply",
      resources: "Reagents & Supplies",
      warehouse: "Cold Facility",
      warehouses: "Cold Facilities",
      allocation: "Lot Allocation",
      allocations: "Lot Allocations",
    },
    statuses: [
      { value: "INBOUND", label: "Received", tone: "accent" },
      { value: "QA_HOLD", label: "Quarantine", tone: "danger" },
      { value: "READY", label: "Released", tone: "success" },
      { value: "STORED", label: "Cold Storage", tone: "info" },
      { value: "DISPATCHED", label: "Dispatched", tone: "warning" },
    ],
    resourceTypes: [
      { value: "REAGENT", label: "Reagent" },
      { value: "PACKAGING", label: "Insulated Packaging" },
      { value: "CONSUMABLE", label: "Lab Consumable" },
      { value: "EQUIPMENT", label: "Monitoring Equipment" },
      { value: "OTHER", label: "Other" },
    ],
  },
};

export function getDomainConfig(industry?: IndustryProfile, custom?: CustomDomainConfig): DomainConfig {
  const base = INDUSTRY_PRESETS[industry ?? "AGRICULTURE"] ?? INDUSTRY_PRESETS.AGRICULTURE;
  if (!custom) return base;
  return {
    ...base,
    terms: {
      item: custom.terms?.item?.trim() || base.terms.item,
      items: custom.terms?.items?.trim() || base.terms.items,
      resource: custom.terms?.resource?.trim() || base.terms.resource,
      resources: custom.terms?.resources?.trim() || base.terms.resources,
      warehouse: custom.terms?.warehouse?.trim() || base.terms.warehouse,
      warehouses: custom.terms?.warehouses?.trim() || base.terms.warehouses,
      allocation: custom.terms?.allocation?.trim() || base.terms.allocation,
      allocations: custom.terms?.allocations?.trim() || base.terms.allocations,
    },
    statuses: base.statuses.map((s) => ({
      ...s,
      label: custom.statusLabels?.[s.value]?.trim() || s.label,
    })),
    resourceTypes: base.resourceTypes.map((r) => ({
      ...r,
      label: custom.resourceTypeLabels?.[r.value]?.trim() || r.label,
    })),
  };
}

const ALL_STATUS_LABELS: Record<CropStatus, StatusOption> = {
  PLANTED: { value: "PLANTED", label: "Planted", tone: "accent" },
  GROWING: { value: "GROWING", label: "Growing", tone: "info" },
  HARVESTED: { value: "HARVESTED", label: "Harvested", tone: "warning" },
  STORED: { value: "STORED", label: "Stored", tone: "success" },
  INBOUND: { value: "INBOUND", label: "Inbound", tone: "accent" },
  IN_PROGRESS: { value: "IN_PROGRESS", label: "In Progress", tone: "info" },
  READY: { value: "READY", label: "Ready", tone: "warning" },
  DISPATCHED: { value: "DISPATCHED", label: "Dispatched", tone: "info" },
  QA_HOLD: { value: "QA_HOLD", label: "QA Hold", tone: "danger" },
};

export function getStatusMeta(status: CropStatus, industry?: IndustryProfile): StatusOption {
  const cfg = getDomainConfig(industry);
  return cfg.statuses.find((s) => s.value === status) ?? ALL_STATUS_LABELS[status] ?? { value: status, label: status, tone: "info" };
}

const ALL_RESOURCE_LABELS: Record<ResourceType, string> = {
  FERTILIZER: "Fertilizer",
  PESTICIDE: "Pesticide",
  RAW_MATERIAL: "Raw Material",
  COMPONENT: "Component",
  PACKAGING: "Packaging",
  CONSUMABLE: "Consumable",
  EQUIPMENT: "Equipment",
  REAGENT: "Reagent",
  OTHER: "Other",
};

export function getResourceTypeLabel(type: ResourceType, industry?: IndustryProfile): string {
  const cfg = getDomainConfig(industry);
  return cfg.resourceTypes.find((r) => r.value === type)?.label ?? ALL_RESOURCE_LABELS[type] ?? type;
}
