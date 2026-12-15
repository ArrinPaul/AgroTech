// Convex error types for allocation validation

export type AllocationErrorType =
  | "INSUFFICIENT_CAPACITY"
  | "INSUFFICIENT_RESOURCES"
  | "WAREHOUSE_NOT_FOUND"
  | "CROP_NOT_FOUND"
  | "UNAUTHORIZED"
  | "INVALID_QUANTITY"
  | "ORGANIZATION_MISMATCH";

export class AllocationError extends Error {
  type: AllocationErrorType;
  details?: unknown;
  constructor(
    type: AllocationErrorType,
    message: string,
    details?: unknown
  ) {
    super(message);
    this.name = "AllocationError";
    this.type = type;
    this.details = details;
  }
}

// Helper to create structured errors
export function createAllocationError(
  type: AllocationErrorType,
  message: string,
  details?: unknown
): AllocationError {
  return new AllocationError(type, message, details);
}

// Frontend error type guards
export function isAllocationError(error: unknown): error is AllocationError {
  return error instanceof AllocationError || (error as { name?: unknown } | null)?.name === "AllocationError";
}

// Extract error message from Convex responses
export function extractErrorMessage(error: unknown): string {
  if (typeof error === "string") return error;
  const message = (error as { message?: unknown } | null)?.message;
  if (typeof message === "string" && message) return message;
  if (error != null && typeof (error as { toString?: unknown }).toString === "function") return String(error);
  return "An unknown error occurred";
}
