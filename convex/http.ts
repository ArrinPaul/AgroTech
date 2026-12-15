/// <reference types="node" />
import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";

const http = httpRouter();

// Verifies a Svix-signed Clerk webhook.
// Set CLERK_WEBHOOK_SECRET (starts with "whsec_") in the Convex dashboard.
async function verifySvix(request: Request, body: string): Promise<boolean> {
  const secret = process.env.CLERK_WEBHOOK_SECRET;
  if (!secret) return false;
  const id = request.headers.get("svix-id");
  const timestamp = request.headers.get("svix-timestamp");
  const signatureHeader = request.headers.get("svix-signature");
  if (!id || !timestamp || !signatureHeader) return false;

  // Reject replays older/newer than 5 minutes
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > 300) return false;

  const keyBytes = Uint8Array.from(atob(secret.replace(/^whsec_/, "")), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${id}.${timestamp}.${body}`));
  const expected = btoa(String.fromCharCode(...new Uint8Array(sig)));

  // Header holds space-separated "v1,<base64>" entries
  return signatureHeader.split(" ").some((part) => {
    const [, value] = part.split(",");
    if (!value || value.length !== expected.length) return false;
    let diff = 0;
    for (let i = 0; i < value.length; i++) diff |= value.charCodeAt(i) ^ expected.charCodeAt(i);
    return diff === 0;
  });
}

// Clerk webhook endpoint (optional — the app also syncs users on sign-in)
http.route({
  path: "/clerk-webhook",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const body = await request.text();
    if (!(await verifySvix(request, body))) {
      return new Response(JSON.stringify({ error: "Invalid or missing webhook signature" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    try {
      const payload = JSON.parse(body);
      await ctx.runMutation(internal.auth.handleWebhook, {
        type: payload.type,
        data: payload.data,
      });
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    } catch (error: any) {
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
  }),
});

async function authenticateApiRequest(
  ctx: Parameters<Parameters<typeof httpAction>[0]>[0],
  request: Request,
  requiredScope: string
) {
  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) return null;
  const key = await ctx.runQuery(internal.integrations.verifyApiKey, { rawKey: token });
  if (!key) return null;
  if (!key.scopes.includes(requiredScope) && !key.scopes.includes("*")) return null;
  return key;
}

http.route({
  path: "/api/v1/items",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const auth = await authenticateApiRequest(ctx, request, "items:read");
    if (!auth) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }
    const items = await ctx.runQuery(internal.integrations.listItemsForApi, {
      organizationId: auth.organizationId,
    });
    return new Response(JSON.stringify({ items }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }),
});

http.route({
  path: "/api/v1/stock-movements",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const auth = await authenticateApiRequest(ctx, request, "stock:read");
    if (!auth) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }
    const movements = await ctx.runQuery(internal.integrations.listMovementsForApi, {
      organizationId: auth.organizationId,
    });
    return new Response(JSON.stringify({ movements }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }),
});

export default http;
