import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.interval("cleanup expired rate limits", { hours: 1 }, internal.rateLimiting.cleanupExpiredRateLimits);
crons.interval("cleanup expired AI cache", { hours: 1 }, internal.aiCache.cleanupExpiredCache);
crons.interval("scan expiring allocations", { hours: 24 }, internal.alerts.scanExpiringAllocations);

export default crons;
