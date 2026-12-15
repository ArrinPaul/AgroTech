// Per-user rate limiting for write paths. Throws ConvexError when exceeded.
// Mutations that throw are rolled back by Convex, so only successful
// operations consume quota, and the limit is keyed on the authenticated user.

import { ConvexError } from "convex/values";
import type { MutationCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";

const MINUTE = 60 * 1000;

export interface RateLimitConfig {
  maxAttempts: number;
  windowMs: number;
}

export const RATE_LIMITS: Record<string, RateLimitConfig> = {
  allocate: { maxAttempts: 60, windowMs: MINUTE },
  deallocate: { maxAttempts: 60, windowMs: MINUTE },
  create_warehouse: { maxAttempts: 30, windowMs: MINUTE },
  create_crop: { maxAttempts: 60, windowMs: MINUTE },
  create_resource: { maxAttempts: 60, windowMs: MINUTE },
  delete_warehouse: { maxAttempts: 30, windowMs: MINUTE },
  delete_crop: { maxAttempts: 30, windowMs: MINUTE },
  delete_resource: { maxAttempts: 30, windowMs: MINUTE },
};

export const DEFAULT_RATE_LIMIT: RateLimitConfig = { maxAttempts: 120, windowMs: MINUTE };

export function rateLimitKey(operation: string, userId: Id<"users">): string {
  return `${operation}:${userId}`;
}

export async function enforceRateLimit(ctx: MutationCtx, userId: Id<"users">, operation: string): Promise<void> {
  const config = RATE_LIMITS[operation] ?? DEFAULT_RATE_LIMIT;
  const key = rateLimitKey(operation, userId);
  const now = Date.now();

  const existing = await ctx.db
    .query("rateLimits")
    .withIndex("by_key", (q) => q.eq("key", key))
    .first();

  if (!existing) {
    await ctx.db.insert("rateLimits", { key, attempts: 1, windowStart: now, windowEnd: now + config.windowMs });
    return;
  }
  if (now > existing.windowEnd) {
    await ctx.db.patch(existing._id, { attempts: 1, windowStart: now, windowEnd: now + config.windowMs });
    return;
  }
  if (existing.attempts >= config.maxAttempts) {
    const seconds = Math.max(1, Math.ceil((existing.windowEnd - now) / 1000));
    throw new ConvexError(`Too many requests. Please wait ${seconds}s and try again.`);
  }
  await ctx.db.patch(existing._id, { attempts: existing.attempts + 1 });
}
