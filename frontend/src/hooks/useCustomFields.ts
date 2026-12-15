import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { useOrganization } from "../contexts/OrganizationContext";
import type { CustomFieldDef, CustomFieldEntityType, CustomFieldValue } from "../types";

export function formatCustomFieldValue(value: CustomFieldValue | undefined): string {
  if (value === undefined || value === null || value === "") return "—";
  if (Array.isArray(value)) return value.length > 0 ? value.join(", ") : "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value);
}

export function useCustomFieldsForEntity(entityType: CustomFieldEntityType): CustomFieldDef[] {
  const { currentOrgId } = useOrganization();
  const defs = useQuery(
    api.customFields.listCustomFields,
    currentOrgId ? { organizationId: currentOrgId, entityType } : "skip"
  );
  return (defs ?? []) as CustomFieldDef[];
}
