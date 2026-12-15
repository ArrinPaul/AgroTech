import { ConvexError, v } from "convex/values";
import { internalAction, internalQuery, mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { requireOrgDoc, requireOrganization } from "./lib/auth";
import { logAudit } from "./lib/activity";

async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function randomHex(byteCount: number): string {
  const bytes = new Uint8Array(byteCount);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export const listApiKeys = query({
  args: { organizationId: v.id("organizations") },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId, ["ADMIN"]);
    const keys = await ctx.db
      .query("apiKeys")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .collect();
    return keys.map(({ keyHash: _hash, ...rest }) => rest);
  },
});

export const createApiKey = mutation({
  args: {
    organizationId: v.id("organizations"),
    name: v.string(),
    scopes: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireOrganization(ctx, args.organizationId, ["ADMIN"]);
    const name = args.name.trim();
    if (!name || name.length > 80) {
      throw new ConvexError("API key name must be 1–80 characters");
    }
    const rawKey = `sl_${randomHex(24)}`;
    const keyPrefix = rawKey.slice(0, 11);
    const keyHash = await sha256Hex(rawKey);
    const id = await ctx.db.insert("apiKeys", {
      organizationId: args.organizationId,
      name,
      keyPrefix,
      keyHash,
      scopes: args.scopes,
      createdBy: user._id,
      createdAt: Date.now(),
    });
    await logAudit(ctx, {
      action: "CREATE_API_KEY",
      entityType: "apiKey",
      entityId: id,
      performedBy: user._id,
      organizationId: args.organizationId,
      details: { name, keyPrefix, scopes: args.scopes },
    });
    return { id, rawKey, keyPrefix };
  },
});

export const revokeApiKey = mutation({
  args: { id: v.id("apiKeys") },
  handler: async (ctx, args) => {
    const { doc, user } = await requireOrgDoc(ctx, "apiKeys", args.id, "API key", ["ADMIN"]);
    await ctx.db.patch(args.id, { revokedAt: Date.now() });
    await logAudit(ctx, {
      action: "REVOKE_API_KEY",
      entityType: "apiKey",
      entityId: args.id,
      performedBy: user._id,
      organizationId: doc.organizationId,
      details: { name: doc.name, keyPrefix: doc.keyPrefix },
    });
    return args.id;
  },
});

export const verifyApiKey = internalQuery({
  args: { rawKey: v.string() },
  handler: async (ctx, args) => {
    const keyHash = await sha256Hex(args.rawKey.trim());
    const doc = await ctx.db
      .query("apiKeys")
      .withIndex("by_key_hash", (q) => q.eq("keyHash", keyHash))
      .first();
    if (!doc || doc.revokedAt !== undefined) return null;
    return { organizationId: doc.organizationId, scopes: doc.scopes };
  },
});

export const listItemsForApi = internalQuery({
  args: { organizationId: v.id("organizations") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("items")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .collect();
  },
});

export const listMovementsForApi = internalQuery({
  args: { organizationId: v.id("organizations") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("stockMovements")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .order("desc")
      .take(200);
  },
});

function validateWebhookUrl(url: string) {
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    throw new ConvexError("Invalid webhook URL");
  }
  const isHttps = parsed.protocol === "https:";
  const isLocalHttp =
    parsed.protocol === "http:" &&
    (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");
  if (!isHttps && !isLocalHttp) {
    throw new ConvexError("Webhook URL must use HTTPS (or http://localhost for local dev)");
  }
  return parsed.toString();
}

export const listWebhooks = query({
  args: { organizationId: v.id("organizations") },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId, ["ADMIN"]);
    const hooks = await ctx.db
      .query("webhooks")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .collect();
    return hooks.map(({ secret: _secret, ...rest }) => rest);
  },
});

export const createWebhook = mutation({
  args: {
    organizationId: v.id("organizations"),
    url: v.string(),
    events: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireOrganization(ctx, args.organizationId, ["ADMIN"]);
    const url = validateWebhookUrl(args.url);
    if (args.events.length === 0) {
      throw new ConvexError("Select at least one webhook event");
    }
    const secret = `whsec_${randomHex(24)}`;
    const now = Date.now();
    const id = await ctx.db.insert("webhooks", {
      organizationId: args.organizationId,
      url,
      events: args.events,
      secret,
      enabled: true,
      createdBy: user._id,
      createdAt: now,
      updatedAt: now,
    });
    await logAudit(ctx, {
      action: "CREATE_WEBHOOK",
      entityType: "webhook",
      entityId: id,
      performedBy: user._id,
      organizationId: args.organizationId,
      details: { url, events: args.events },
    });
    return { id, secret };
  },
});

export const toggleWebhook = mutation({
  args: { id: v.id("webhooks"), enabled: v.boolean() },
  handler: async (ctx, args) => {
    const { doc, user } = await requireOrgDoc(ctx, "webhooks", args.id, "Webhook", ["ADMIN"]);
    await ctx.db.patch(args.id, { enabled: args.enabled, updatedAt: Date.now() });
    await logAudit(ctx, {
      action: "TOGGLE_WEBHOOK",
      entityType: "webhook",
      entityId: args.id,
      performedBy: user._id,
      organizationId: doc.organizationId,
      details: { enabled: args.enabled },
    });
    return args.id;
  },
});

export const deleteWebhook = mutation({
  args: { id: v.id("webhooks") },
  handler: async (ctx, args) => {
    const { doc, user } = await requireOrgDoc(ctx, "webhooks", args.id, "Webhook", ["ADMIN"]);
    await ctx.db.delete(args.id);
    await logAudit(ctx, {
      action: "DELETE_WEBHOOK",
      entityType: "webhook",
      entityId: args.id,
      performedBy: user._id,
      organizationId: doc.organizationId,
      details: { url: doc.url },
    });
    return args.id;
  },
});

export const getActiveWebhooksForEvent = internalQuery({
  args: { organizationId: v.id("organizations"), event: v.string() },
  handler: async (ctx, args) => {
    const hooks = await ctx.db
      .query("webhooks")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .collect();
    return hooks.filter((h) => h.enabled && h.events.includes(args.event));
  },
});

export const dispatchWebhookEvent = internalAction({
  args: {
    organizationId: v.id("organizations"),
    event: v.string(),
    payload: v.string(),
  },
  handler: async (ctx, args) => {
    const hooks = await ctx.runQuery(internal.integrations.getActiveWebhooksForEvent, {
      organizationId: args.organizationId,
      event: args.event,
    });
    for (const hook of hooks) {
      const key = await crypto.subtle.importKey(
        "raw",
        new TextEncoder().encode(hook.secret),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["sign"]
      );
      const sigBytes = await crypto.subtle.sign(
        "HMAC",
        key,
        new TextEncoder().encode(args.payload)
      );
      const sigHex = Array.from(new Uint8Array(sigBytes))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");

      await fetch(hook.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-StockLedger-Event": args.event,
          "X-StockLedger-Signature": `sha256=${sigHex}`,
        },
        body: args.payload,
      }).catch(() => undefined);
    }
  },
});
