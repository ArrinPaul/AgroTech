import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Role } from "../types";

/**
 * Role of the signed-in user and what the UI should let them do.
 * Mirrors the backend rules in convex/lib/auth.ts (the backend still enforces them).
 *   ADMIN / MANAGER: create, edit and delete warehouses, items, resources and links
 *   OPERATOR:        view everything, allocate / deallocate, adjust stock, change item status
 */
export function usePermissions() {
  const me = useQuery(api.auth.getCurrentUser);
  const role = (me?.role ?? null) as Role | null;
  return {
    isLoading: me === undefined,
    role,
    canManage: role === "ADMIN" || role === "MANAGER",
    isAdmin: role === "ADMIN",
  };
}
