import { v } from "convex/values";

export const industryValidator = v.union(
  v.literal("AGRICULTURE"),
  v.literal("GENERAL"),
  v.literal("RETAIL"),
  v.literal("MANUFACTURING"),
  v.literal("COLD_CHAIN")
);

export const itemStatusValidator = v.union(
  // Agriculture lifecycle
  v.literal("PLANTED"),
  v.literal("GROWING"),
  v.literal("HARVESTED"),
  v.literal("STORED"),
  // Universal / Retail / Manufacturing / Cold Chain lifecycle
  v.literal("INBOUND"),
  v.literal("IN_PROGRESS"),
  v.literal("READY"),
  v.literal("DISPATCHED"),
  v.literal("QA_HOLD")
);

export const resourceTypeValidator = v.union(
  // Agriculture inputs
  v.literal("FERTILIZER"),
  v.literal("PESTICIDE"),
  // Universal / Industrial inputs
  v.literal("RAW_MATERIAL"),
  v.literal("COMPONENT"),
  v.literal("PACKAGING"),
  v.literal("CONSUMABLE"),
  v.literal("EQUIPMENT"),
  v.literal("REAGENT"),
  v.literal("OTHER")
);
