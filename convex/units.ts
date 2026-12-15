import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { MANAGE_ROLES, requireOrgDoc, requireOrganization } from "./lib/auth";
import { logAudit } from "./lib/activity";

/** Pure conversion between two compatible units sharing the same baseUnitSymbol. */
export function convertBetweenUnits(
  quantity: number,
  fromUnit: Pick<Doc<"unitDefinitions">, "symbol" | "baseUnitSymbol" | "conversionFactor">,
  toUnit: Pick<Doc<"unitDefinitions">, "symbol" | "baseUnitSymbol" | "conversionFactor">
) {
  if (!Number.isFinite(quantity)) {
    throw new ConvexError("Quantity must be a finite number");
  }
  if (fromUnit.baseUnitSymbol !== toUnit.baseUnitSymbol) {
    throw new ConvexError(
      `Incompatible units: ${fromUnit.symbol} (base ${fromUnit.baseUnitSymbol}) cannot convert to ${toUnit.symbol} (base ${toUnit.baseUnitSymbol})`
    );
  }
  const inBase = quantity * fromUnit.conversionFactor;
  return inBase / toUnit.conversionFactor;
}

export const listUnits = query({
  args: { organizationId: v.id("organizations") },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId);
    return await ctx.db
      .query("unitDefinitions")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .collect();
  },
});

export const createUnit = mutation({
  args: {
    organizationId: v.id("organizations"),
    name: v.string(),
    symbol: v.string(),
    baseUnitSymbol: v.string(),
    conversionFactor: v.number(),
  },
  handler: async (ctx, args) => {
    const user = await requireOrganization(ctx, args.organizationId, MANAGE_ROLES);
    const name = args.name.trim();
    const symbol = args.symbol.trim();
    const baseUnitSymbol = args.baseUnitSymbol.trim();
    if (!name || !symbol || !baseUnitSymbol) {
      throw new ConvexError("Unit name, symbol, and base unit symbol are required");
    }
    if (!Number.isFinite(args.conversionFactor) || args.conversionFactor <= 0) {
      throw new ConvexError("Conversion factor must be greater than 0");
    }
    const dup = await ctx.db
      .query("unitDefinitions")
      .withIndex("by_org_symbol", (q) =>
        q.eq("organizationId", args.organizationId).eq("symbol", symbol)
      )
      .first();
    if (dup) {
      throw new ConvexError(`Unit "${symbol}" already exists`);
    }
    const now = Date.now();
    const id = await ctx.db.insert("unitDefinitions", {
      organizationId: args.organizationId,
      name,
      symbol,
      baseUnitSymbol,
      conversionFactor: args.conversionFactor,
      createdAt: now,
      updatedAt: now,
    });
    await logAudit(ctx, {
      action: "CREATE_UNIT",
      entityType: "unitDefinition",
      entityId: id,
      performedBy: user._id,
      organizationId: args.organizationId,
      details: { name, symbol, baseUnitSymbol, conversionFactor: args.conversionFactor },
    });
    return id;
  },
});

export const deleteUnit = mutation({
  args: { id: v.id("unitDefinitions") },
  handler: async (ctx, args) => {
    const { doc, user } = await requireOrgDoc(
      ctx,
      "unitDefinitions",
      args.id,
      "Unit",
      MANAGE_ROLES
    );
    await ctx.db.delete(args.id);
    await logAudit(ctx, {
      action: "DELETE_UNIT",
      entityType: "unitDefinition",
      entityId: args.id,
      performedBy: user._id,
      organizationId: doc.organizationId,
      details: { symbol: doc.symbol },
    });
    return args.id;
  },
});

export const convertQuantity = query({
  args: {
    quantity: v.number(),
    fromUnitId: v.id("unitDefinitions"),
    toUnitId: v.id("unitDefinitions"),
  },
  handler: async (ctx, args) => {
    const { doc: fromUnit } = await requireOrgDoc(ctx, "unitDefinitions", args.fromUnitId, "From unit");
    const { doc: toUnit } = await requireOrgDoc(ctx, "unitDefinitions", args.toUnitId, "To unit");
    if (fromUnit.organizationId !== toUnit.organizationId) {
      throw new ConvexError("Units must belong to the same organization");
    }
    return {
      quantity: convertBetweenUnits(args.quantity, fromUnit, toUnit),
      fromSymbol: fromUnit.symbol,
      toSymbol: toUnit.symbol,
    };
  },
});
