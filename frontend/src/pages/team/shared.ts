import type { Role } from "../../types";

export const ROLES: Role[] = ["ADMIN", "MANAGER", "OPERATOR"];
export const ROLE_HELP: Record<Role, string> = {
  ADMIN: "Everything, including team and roles",
  MANAGER: "Create, edit and delete warehouses, items and resources",
  OPERATOR: "View data, allocate, adjust stock and update item status",
};
