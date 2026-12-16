/// <reference types="node" />
import { httpRouter } from "convex/server";
import { ConvexError } from "convex/values";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { publicJwks } from "./lib/jwt";

const http = httpRouter();

// Public signing keys for access tokens issued by convex/authApi.ts.
// Convex fetches this (see convex/auth.config.ts) to verify every signed-in request.
http.route({
  path: "/.well-known/jwks.json",
  method: "GET",
  handler: httpAction(async () => {
    try {
      return new Response(JSON.stringify(await publicJwks()), {
        status: 200,
        headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=300" },
      });
    } catch {
      return new Response(JSON.stringify({ error: "Auth keys are not configured" }), {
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

// Public contact form (marketing site). Set CONTACT_ALLOWED_ORIGIN to the site's
// origin in production; it falls back to "*" because the route only stores a message.
function contactHeaders() {
  return {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": process.env.CONTACT_ALLOWED_ORIGIN || "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}

http.route({
  path: "/contact",
  method: "OPTIONS",
  handler: httpAction(async () => new Response(null, { status: 204, headers: contactHeaders() })),
});

http.route({
  path: "/contact",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const reply = (status: number, body: Record<string, unknown>) =>
      new Response(JSON.stringify(body), { status, headers: contactHeaders() });
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return reply(400, { error: "Invalid request." });
    }
    // Honeypot: real visitors never fill the hidden "website" field. Pretend success.
    if (typeof body.website === "string" && body.website.trim() !== "") return reply(200, { ok: true });
    const text = (x: unknown) => (typeof x === "string" ? x : "");
    const caller = (request.headers.get("x-forwarded-for") ?? "unknown").split(",")[0].trim() || "unknown";
    try {
      await ctx.runMutation(internal.contact.submit, {
        name: text(body.name),
        email: text(body.email),
        kind: text(body.kind) || undefined,
        message: text(body.message),
        caller,
      });
      return reply(200, { ok: true });
    } catch (err) {
      const msg = err instanceof ConvexError && typeof err.data === "string" ? err.data : "Something went wrong. Please try again.";
      return reply(err instanceof ConvexError ? 400 : 500, { error: msg });
    }
  }),
});

export default http;
