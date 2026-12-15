import { v } from "convex/values";
import { query, internalMutation } from "./_generated/server";
import { requireUser } from "./lib/auth";
import { DEFAULT_RATE_LIMIT, RATE_LIMITS, rateLimitKey } from "./lib/rateLimit";

// Enforcement lives in lib/rateLimit.ts (enforceRateLimit) and is called from the
// write mutations themselves. There is deliberately no public "check" mutation.

// Query rate limit status for the signed-in user (read-only)
export const getRateLimitStatus = query({
  args: { operation: v.string() },
  handler: async (ctx, args) => {
    const me = await requireUser(ctx);
    const config = RATE_LIMITS[args.operation] ?? DEFAULT_RATE_LIMIT;
    const now = Date.now();

    const existing = await ctx.db
      .query("rateLimits")
      .withIndex("by_key", (q) => q.eq("key", rateLimitKey(args.operation, me._id)))
      .first();

    if (!existing || now > existing.windowEnd) {
      return { remaining: config.maxAttempts, resetAt: now + config.windowMs, limited: false };
    }

    const remaining = Math.max(0, config.maxAttempts - existing.attempts);
    return {
      remaining,
      resetAt: existing.windowEnd,
      limited: remaining === 0,
      retryAfterMs: remaining === 0 ? existing.windowEnd - now : 0,
    };
  },
});

// Delete expired rate limit entries (run by the cron in crons.ts)
export const cleanupExpiredRateLimits = internalMutation({
  handler: async (ctx) => {
    const cutoff = Date.now() - 60000; // 1 min grace period after the window ends
    const batch = await ctx.db.query("rateLimits").take(500);
    let deleted = 0;
    for (const entry of batch) {
      if (entry.windowEnd < cutoff) {
        await ctx.db.delete(entry._id);
        deleted++;
      }
    }
    return deleted;
  },
});
