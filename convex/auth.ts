import { ConvexError, v } from "convex/values";
import { mutation, query, internalMutation } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import { getCurrentUser as loadCurrentUser } from "./lib/auth";

// Clerk webhook payload → display name / email
function nameFrom(data: any, fallback?: string) {
  if (data.first_name && data.last_name) return `${data.first_name} ${data.last_name}`;
  return data.first_name || data.username || fallback || data.email_addresses?.[0]?.email_address || "User";
}

// Every new user gets their own organization and is its ADMIN.
// (Previously every sign-up was dropped into the first organization in the
// database as ADMIN, which exposed every tenant's data to every new user.)
async function createPersonalOrganization(ctx: MutationCtx, displayName: string) {
  const first = displayName.split(/[\s@]/)[0] || "My";
  return await ctx.db.insert("organizations", {
    name: `${first}'s Farm`,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });
}

// Internal webhook handler (called from http.ts after signature verification)
export const handleWebhook = internalMutation({
  args: {
    type: v.string(),
    data: v.any(),
  },
  handler: async (ctx, { type, data }) => {
    if (!data?.id) return { success: false };
    const existing = await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (q) => q.eq("clerkId", data.id))
      .first();

    if (type === "user.created" || type === "user.updated") {
      const email = (data.email_addresses?.[0]?.email_address || existing?.email || "").toLowerCase();
      if (existing) {
        // Upsert: the frontend may already have created this user via createOrGetUser
        await ctx.db.patch(existing._id, {
          email,
          name: nameFrom(data, existing.name),
          updatedAt: Date.now(),
        });
        return { success: true };
      }
      if (type === "user.created") {
        const name = nameFrom(data);
        const organizationId = await createPersonalOrganization(ctx, name);
        await ctx.db.insert("users", {
          clerkId: data.id,
          email,
          name,
          role: "ADMIN",
          organizationId,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
      }
      return { success: true };
    }

    if (type === "user.deleted" && existing) {
      await ctx.db.delete(existing._id);
    }

    return { success: true };
  },
});

// Look up a user by Clerk ID — only your own record.
export const getUserByClerkId = query({
  args: { clerkId: v.string() },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity || identity.subject !== args.clerkId) return null;
    return await loadCurrentUser(ctx);
  },
});

// Get a user's role (same organization only)
export const getUserRole = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    const me = await loadCurrentUser(ctx);
    const user = await ctx.db.get(args.userId);
    if (!me || !user || user.organizationId !== me.organizationId) return null;
    return user.role;
  },
});

// Current signed-in user (null when signed out or not yet synced)
export const getCurrentUser = query({
  args: {},
  handler: async (ctx) => loadCurrentUser(ctx),
});

// Create or fetch the Convex user for the signed-in Clerk user.
// Identity comes from the verified JWT, never from client-supplied IDs.
export const createOrGetUser = mutation({
  args: {
    // Optional profile hints from the Clerk client (used only if the JWT lacks them)
    clerkId: v.optional(v.string()),
    email: v.optional(v.string()),
    name: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new ConvexError(
        "Not authenticated with Convex. Check the Clerk 'convex' JWT template and CLERK_JWT_ISSUER_DOMAIN (see convex/auth.config.ts)."
      );
    }

    const email = (identity.email || args.email || "").toLowerCase();
    const name = identity.name || args.name || email || "User";

    const existingUser = await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject))
      .first();

    if (existingUser) {
      if (!existingUser.organizationId) {
        const organizationId = await createPersonalOrganization(ctx, existingUser.name || name);
        await ctx.db.patch(existingUser._id, { organizationId, role: "ADMIN", updatedAt: Date.now() });
        return await ctx.db.get(existingUser._id);
      }
      return existingUser;
    }

    const organizationId = await createPersonalOrganization(ctx, name);
    const userId = await ctx.db.insert("users", {
      clerkId: identity.subject,
      email,
      name,
      role: "ADMIN", // owner of their own organization
      organizationId,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    return await ctx.db.get(userId);
  },
});

// Check whether the signed-in user has one of the given roles
export const checkRole = query({
  args: {
    requiredRoles: v.array(v.union(v.literal("ADMIN"), v.literal("MANAGER"), v.literal("OPERATOR"))),
  },
  handler: async (ctx, args) => {
    const user = await loadCurrentUser(ctx);
    return !!user && args.requiredRoles.includes(user.role);
  },
});
