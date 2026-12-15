import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { MANAGE_ROLES, requireOrgDoc, requireOrganization } from "./lib/auth";
import { logAudit } from "./lib/activity";

export const fieldTypeValidator = v.union(
  v.literal("text"),
  v.literal("number"),
  v.literal("boolean"),
  v.literal("select"),
  v.literal("date")
);

export const customFieldValuesValidator = v.record(
  v.string(),
  v.union(v.string(), v.number(), v.boolean())
);

export type CustomFieldValues = Record<string, string | number | boolean>;

function normalizeKey(raw: string) {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/** Validate item customFields against org customFieldDefinitions matching the item's category. */
export async function validateItemCustomFields(
  ctx: QueryCtx,
  organizationId: Id<"organizations">,
  category: string | undefined,
  values: CustomFieldValues | undefined
): Promise<CustomFieldValues | undefined> {
  const defs = await ctx.db
    .query("customFieldDefinitions")
    .withIndex("by_organization", (q) => q.eq("organizationId", organizationId))
    .collect();

  const applicable = defs.filter(
    (d) => !d.category || (category && d.category.toLowerCase() === category.toLowerCase())
  );

  const sanitized: CustomFieldValues = values ? { ...values } : {};

  for (const def of applicable) {
    const val = sanitized[def.key];
    const isEmpty = val === undefined || val === "";
    if (def.required && isEmpty) {
      throw new ConvexError(`Custom field "${def.name}" is required`);
    }
    if (isEmpty) {
      delete sanitized[def.key];
      continue;
    }
    if (def.fieldType === "number" && (typeof val !== "number" || !Number.isFinite(val))) {
      throw new ConvexError(`Custom field "${def.name}" must be a valid number`);
    }
    if (def.fieldType === "boolean" && typeof val !== "boolean") {
      throw new ConvexError(`Custom field "${def.name}" must be a boolean`);
    }
    if ((def.fieldType === "text" || def.fieldType === "date") && typeof val !== "string") {
      throw new ConvexError(`Custom field "${def.name}" must be text`);
    }
    if (def.fieldType === "select") {
      if (typeof val !== "string" || (def.options && !def.options.includes(val))) {
        throw new ConvexError(`Custom field "${def.name}" has an invalid option`);
      }
    }
  }

  return Object.keys(sanitized).length > 0 ? sanitized : undefined;
}

export const listCustomFields = query({
  args: {
    organizationId: v.id("organizations"),
    category: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId);
    const defs = await ctx.db
      .query("customFieldDefinitions")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .collect();
    if (!args.category) return defs;
    const cat = args.category.toLowerCase();
    return defs.filter((d) => !d.category || d.category.toLowerCase() === cat);
  },
});

export const createCustomField = mutation({
  args: {
    organizationId: v.id("organizations"),
    name: v.string(),
    key: v.optional(v.string()),
    fieldType: fieldTypeValidator,
    options: v.optional(v.array(v.string())),
    required: v.boolean(),
    category: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireOrganization(ctx, args.organizationId, MANAGE_ROLES);
    const name = args.name.trim();
    if (!name || name.length > 80) {
      throw new ConvexError("Field name must be 1–80 characters");
    }
    const key = normalizeKey(args.key || name);
    if (!key) throw new ConvexError("Field key must contain letters or numbers");

    const dup = await ctx.db
      .query("customFieldDefinitions")
      .withIndex("by_org_key", (q) => q.eq("organizationId", args.organizationId).eq("key", key))
      .first();
    if (dup) {
      throw new ConvexError(`A custom field with key "${key}" already exists`);
    }

    const options =
      args.fieldType === "select"
        ? (args.options ?? []).map((o) => o.trim()).filter(Boolean)
        : undefined;
    if (args.fieldType === "select" && (!options || options.length === 0)) {
      throw new ConvexError("Select fields require at least one option");
    }

    const now = Date.now();
    const id = await ctx.db.insert("customFieldDefinitions", {
      organizationId: args.organizationId,
      name,
      key,
      fieldType: args.fieldType,
      options,
      required: args.required,
      category: args.category?.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    });
    await logAudit(ctx, {
      action: "CREATE_CUSTOM_FIELD",
      entityType: "customField",
      entityId: id,
      performedBy: user._id,
      organizationId: args.organizationId,
      details: { name, key, fieldType: args.fieldType, category: args.category },
    });
    return id;
  },
});

export const updateCustomField = mutation({
  args: {
    id: v.id("customFieldDefinitions"),
    name: v.optional(v.string()),
    options: v.optional(v.array(v.string())),
    required: v.optional(v.boolean()),
    category: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { doc, user } = await requireOrgDoc(
      ctx,
      "customFieldDefinitions",
      args.id,
      "Custom field",
      MANAGE_ROLES
    );
    const updates: {
      name?: string;
      options?: string[];
      required?: boolean;
      category?: string;
      updatedAt: number;
    } = { updatedAt: Date.now() };
    if (args.name !== undefined) {
      const name = args.name.trim();
      if (!name || name.length > 80) throw new ConvexError("Field name must be 1–80 characters");
      updates.name = name;
    }
    if (args.options !== undefined && doc.fieldType === "select") {
      const options = args.options.map((o) => o.trim()).filter(Boolean);
      if (options.length === 0) throw new ConvexError("Select fields require at least one option");
      updates.options = options;
    }
    if (args.required !== undefined) updates.required = args.required;
    if (args.category !== undefined) updates.category = args.category.trim() || undefined;

    await ctx.db.patch(args.id, updates);
    await logAudit(ctx, {
      action: "UPDATE_CUSTOM_FIELD",
      entityType: "customField",
      entityId: args.id,
      performedBy: user._id,
      organizationId: doc.organizationId,
      details: updates,
    });
    return args.id;
  },
});

export const deleteCustomField = mutation({
  args: { id: v.id("customFieldDefinitions") },
  handler: async (ctx, args) => {
    const { doc, user } = await requireOrgDoc(
      ctx,
      "customFieldDefinitions",
      args.id,
      "Custom field",
      MANAGE_ROLES
    );
    await ctx.db.delete(args.id);
    await logAudit(ctx, {
      action: "DELETE_CUSTOM_FIELD",
      entityType: "customField",
      entityId: args.id,
      performedBy: user._id,
      organizationId: doc.organizationId,
      details: { name: doc.name, key: doc.key },
    });
    return args.id;
  },
});
