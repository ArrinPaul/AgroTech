import { v } from "convex/values";
import { query } from "./_generated/server";
import { getCurrentUser as loadCurrentUser, toPublicUser } from "./lib/auth";

// Sign-up, sign-in and sessions live in convex/authApi.ts (custom auth system).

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

// Current signed-in user (null when signed out)
export const getCurrentUser = query({
  args: {},
  handler: async (ctx) => {
    const user = await loadCurrentUser(ctx);
    if (!user) return null;
    return toPublicUser(user); // never send credential fields to the browser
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
