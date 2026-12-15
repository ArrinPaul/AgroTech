import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireOrganization, requireUser } from "./lib/auth";
import { logAudit } from "./lib/activity";

const roleValidator = v.union(v.literal("ADMIN"), v.literal("MANAGER"), v.literal("OPERATOR"));

// NOTE: there is deliberately no public createUser / updateUserOrganization.
// Both let an admin of ANY org (everyone is admin of their own personal org)
// pull or pre-register other people's accounts into their tenant. Users are
// provisioned only by createOrGetUser (own identity) and the Clerk webhook.

// Get user by ID (same organization only)
export const getUser = query({
  args: { id: v.id("users") },
  handler: async (ctx, args) => {
    const me = await requireUser(ctx);
    const user = await ctx.db.get(args.id);
    if (!user || user.organizationId !== me.organizationId) return null;
    return user;
  },
});

// Get user by Clerk ID (same organization only)
export const getUserByClerkId = query({
  args: { clerkId: v.string() },
  handler: async (ctx, args) => {
    const me = await requireUser(ctx);
    const user = await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (q) => q.eq("clerkId", args.clerkId))
      .first();
    if (!user || user.organizationId !== me.organizationId) return null;
    return user;
  },
});

// List users in an organization (members only)
export const listUsers = query({
  args: { organizationId: v.id("organizations") },
  handler: async (ctx, args) => {
    await requireOrganization(ctx, args.organizationId);
    return await ctx.db
      .query("users")
      .withIndex("by_organization", (q) => q.eq("organizationId", args.organizationId))
      .collect();
  },
});

// Change a member's role (Admin of that organization only)
export const updateUserRole = mutation({
  args: { userId: v.id("users"), role: roleValidator },
  handler: async (ctx, args) => {
    const target = await ctx.db.get(args.userId);
    if (!target || !target.organizationId) throw new ConvexError("User not found");
    const me = await requireOrganization(ctx, target.organizationId, ["ADMIN"]);
    if (target._id === me._id && args.role !== "ADMIN") {
      const admins = (await ctx.db
        .query("users")
        .withIndex("by_organization", (q) => q.eq("organizationId", target.organizationId))
        .collect()).filter((u) => u.role === "ADMIN");
      if (admins.length <= 1) throw new ConvexError("You are the only admin. Promote someone else first.");
    }
    await ctx.db.patch(args.userId, { role: args.role, updatedAt: Date.now() });
    await logAudit(ctx, {
      action: "UPDATE_USER_ROLE", entityType: "user", entityId: args.userId,
      performedBy: me._id, organizationId: target.organizationId, details: { role: args.role },
    });
    return args.userId;
  },
});

// Remove a user record (Admin of that organization only)
export const deleteUser = mutation({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    const target = await ctx.db.get(args.userId);
    if (!target || !target.organizationId) throw new ConvexError("User not found");
    const me = await requireOrganization(ctx, target.organizationId, ["ADMIN"]);
    if (target._id === me._id) throw new ConvexError("You cannot delete your own account here.");
    await ctx.db.delete(args.userId);
    await logAudit(ctx, {
      action: "DELETE_USER", entityType: "user", entityId: args.userId,
      performedBy: me._id, organizationId: target.organizationId,
    });
    return args.userId;
  },
});

// Add an existing AgroTech user (they must have signed up once) to the
// caller's organization by email (Admin only). They join with the given role.
//
// Safety: the target is only moved if their current organization is an unused
// personal one (they are its only member and it holds no farm data). Otherwise
// an admin of any org could hijack a user out of a live tenant.
export const addMemberByEmail = mutation({
  args: { email: v.string(), role: roleValidator },
  handler: async (ctx, args) => {
    const me = await requireUser(ctx);
    if (!me.organizationId) throw new ConvexError("You have no organization");
    await requireOrganization(ctx, me.organizationId, ["ADMIN"]);

    const email = args.email.trim().toLowerCase();
    if (!email) throw new ConvexError("Email is required");
    const target = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", email))
      .first();
    if (!target) {
      throw new ConvexError("No account with that email. Ask them to sign up first, then add them here.");
    }
    if (target.organizationId === me.organizationId) {
      throw new ConvexError("That person is already in your organization.");
    }

    const oldOrgId = target.organizationId;
    if (oldOrgId) {
      const members = await ctx.db
        .query("users")
        .withIndex("by_organization", (q) => q.eq("organizationId", oldOrgId))
        .take(2);
      const hasWarehouse = await ctx.db
        .query("warehouses")
        .withIndex("by_organization", (q) => q.eq("organizationId", oldOrgId))
        .first();
      const hasCrop = await ctx.db
        .query("crops")
        .withIndex("by_organization", (q) => q.eq("organizationId", oldOrgId))
        .first();
      const hasResource = await ctx.db
        .query("resources")
        .withIndex("by_organization", (q) => q.eq("organizationId", oldOrgId))
        .first();
      if (members.length > 1 || hasWarehouse || hasCrop || hasResource) {
        throw new ConvexError(
          "That person already belongs to an active organization, so they can't be added. Ask them to leave it or use a different account."
        );
      }
    }

    await ctx.db.patch(target._id, { organizationId: me.organizationId, role: args.role, updatedAt: Date.now() });
    await logAudit(ctx, {
      action: "ADD_USER_TO_ORGANIZATION", entityType: "user", entityId: target._id,
      performedBy: me._id, organizationId: me.organizationId, details: { email, role: args.role },
    });
    return target._id;
  },
});
