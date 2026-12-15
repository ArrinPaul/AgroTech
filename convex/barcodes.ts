import { ConvexError, v } from "convex/values";
import { query } from "./_generated/server";
import { requireOrganization } from "./lib/auth";

/**
 * Look up an item, resource, or lot by scanned barcode / QR / SKU / lotNumber
 * within the caller's organization.
 */
export const lookupByBarcode = query({
  args: {
    organizationId: v.id("organizations"),
    code: v.string(),
  },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId);
    const code = args.code.trim();
    if (!code) {
      throw new ConvexError("Barcode or QR code is required");
    }

    const [itemByBarcode, resourceByBarcode, lotByNumber] = await Promise.all([
      ctx.db
        .query("items")
        .withIndex("by_org_barcode", (q) =>
          q.eq("organizationId", args.organizationId).eq("barcode", code)
        )
        .first(),
      ctx.db
        .query("resources")
        .withIndex("by_org_barcode", (q) =>
          q.eq("organizationId", args.organizationId).eq("barcode", code)
        )
        .first(),
      ctx.db
        .query("lots")
        .withIndex("by_org_lot", (q) =>
          q.eq("organizationId", args.organizationId).eq("lotNumber", code)
        )
        .first(),
    ]);

    if (itemByBarcode) {
      return { kind: "item" as const, item: itemByBarcode };
    }
    if (resourceByBarcode) {
      return { kind: "resource" as const, resource: resourceByBarcode };
    }
    if (lotByNumber) {
      const item = await ctx.db.get(lotByNumber.itemId);
      return { kind: "lot" as const, lot: lotByNumber, item };
    }

    // Fallback: match item SKU if barcode didn't match directly
    const items = await ctx.db
      .query("items")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .collect();
    const bySku = items.find((i) => i.sku?.toLowerCase() === code.toLowerCase());
    if (bySku) {
      return { kind: "item" as const, item: bySku };
    }

    return null;
  },
});
