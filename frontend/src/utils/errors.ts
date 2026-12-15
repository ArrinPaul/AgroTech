// Frontend utility to turn Convex errors into user-friendly messages.
//
// The backend throws ConvexError("message") for every user-facing problem.
// ConvexError data survives in production deployments; plain Error messages
// are redacted to "Server Error" there, so we read `data` first.

import { ConvexError } from "convex/values";

function stripConvexNoise(message: string): string {
  // Dev deployments prefix messages like:
  // "[CONVEX M(items:createItem)] [Request ID: abc] Server Error\nUncaught ConvexError: Quantity ... at handler (...)"
  let m = message.replace(/\[CONVEX [^\]]*\]\s*/g, "").replace(/\[Request ID: [^\]]*\]\s*/g, "");
  m = m.replace(/^Server Error\s*/, "");
  m = m.replace(/^Uncaught (Convex)?Error:\s*/m, "");
  const atIdx = m.search(/\n\s*at /);
  if (atIdx >= 0) m = m.slice(0, atIdx);
  m = m.replace(/^Uncaught (Convex)?Error:\s*/, "");
  return m.trim();
}

export function getErrorMessage(error: unknown): string {
  if (typeof error === "string") return error;

  if (error instanceof ConvexError) {
    const data = error.data as unknown;
    if (typeof data === "string") return data;
    if (data && typeof data === "object" && "message" in data && typeof (data as { message: unknown }).message === "string") {
      return (data as { message: string }).message;
    }
  }

  if (error && typeof error === "object" && "message" in error && typeof error.message === "string") {
    return stripConvexNoise(error.message);
  }

  return "An unexpected error occurred";
}

// User-friendly error messages for common scenarios
export const ERROR_MESSAGES = {
  NETWORK: "Unable to connect. Please check your internet connection.",
  AUTH: "Your session has expired. Please sign in again.",
  PERMISSION: "You don't have permission to perform this action.",
  NOT_FOUND: "The requested item was not found. It may have been deleted.",
  VALIDATION: "Please check your input and try again.",
  UNKNOWN: "Something went wrong. Please try again later.",
};

export function getFriendlyErrorMessage(error: unknown): string {
  const message = getErrorMessage(error);
  const lower = message.toLowerCase();

  if (lower.includes("not authenticated")) return ERROR_MESSAGES.AUTH;
  if (lower.includes("failed to fetch") || lower.includes("network")) return ERROR_MESSAGES.NETWORK;
  if (lower.includes("argumentvalidationerror") || lower.includes("validator")) return ERROR_MESSAGES.VALIDATION;
  if (lower === "server error" || lower === "") return ERROR_MESSAGES.UNKNOWN;

  // Backend messages are written for users already (permission, not found, insufficient, ...)
  if (message.length <= 300) return message;
  return ERROR_MESSAGES.UNKNOWN;
}
