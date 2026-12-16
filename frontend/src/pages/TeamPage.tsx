import i18n from "../i18n";
import { useTranslation } from "react-i18next";
import { useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { Users, UserPlus, Shield, Building2, SlidersHorizontal, Trash2, Bell, Key, Webhook, Lock } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { useData } from "../contexts/DataContext";
import { useOrganization } from "../contexts/OrganizationContext";
import { usePermissions } from "../hooks/usePermissions";
import { useToast } from "../components/Toast";
import ConfirmDialog from "../components/ConfirmDialog";
import EmptyState from "../components/EmptyState";
import { SkeletonTable } from "../components/Skeleton";
import { getFriendlyErrorMessage } from "../utils/errors";
import { PageHeader, Button, Tabs } from "../components/ui";
import { INDUSTRY_PRESETS } from "../config/domain";
import type { IndustryProfile, Role } from "../types";

const ROLES: Role[] = ["ADMIN", "MANAGER", "OPERATOR"];
const ROLE_HELP: Record<Role, string> = {
  ADMIN: "Everything, including team and roles",
  MANAGER: "Create, edit and delete warehouses, items and resources",
  OPERATOR: "View data, allocate, adjust stock and update item status",
};

export default function TeamPage({ mode = "team" }: { mode?: "team" | "settings" }) {
  const { t } = useTranslation();
  const { currentOrgId, selectedOrganization } = useOrganization();
  const { warehouses } = useData();
  const { isAdmin, canManage, role: myRole } = usePermissions();
  const me = useQuery(api.auth.getCurrentUser);
  const members = useQuery(api.users.listUsers, currentOrgId ? { organizationId: currentOrgId } : "skip");
  const updateRole = useMutation(api.users.updateUserRole);
  const removeUser = useMutation(api.users.deleteUser);
  const sendInvite = useAction(api.invites.sendInvite);
  const invites = useQuery(api.invites.listInvites, currentOrgId && isAdmin ? { organizationId: currentOrgId } : "skip");
  const revokeInvite = useMutation(api.invites.revokeInvite);
  const updateOrganization = useMutation(api.organizations.updateOrganization);
  const customFields = useQuery(api.customFields.listCustomFields, currentOrgId ? { organizationId: currentOrgId } : "skip");
  const createCustomField = useMutation(api.customFields.createCustomField);
  const deleteCustomField = useMutation(api.customFields.deleteCustomField);
  const categories = useQuery(api.itemCategories.listCategories, currentOrgId ? { organizationId: currentOrgId } : "skip");
  const createCategory = useMutation(api.itemCategories.createCategory);
  const deleteCategory = useMutation(api.itemCategories.deleteCategory);
  const units = useQuery(api.units.listUnits, currentOrgId ? { organizationId: currentOrgId } : "skip");
  const createUnit = useMutation(api.units.createUnit);
  const deleteUnit = useMutation(api.units.deleteUnit);
  const alertRules = useQuery(api.alerts.listAlertRules, currentOrgId ? { organizationId: currentOrgId } : "skip");
  const upsertAlertRule = useMutation(api.alerts.upsertAlertRule);
  const apiKeys = useQuery(api.integrations.listApiKeys, currentOrgId && isAdmin ? { organizationId: currentOrgId } : "skip");
  const createApiKey = useMutation(api.integrations.createApiKey);
  const revokeApiKey = useMutation(api.integrations.revokeApiKey);
  const webhooks = useQuery(api.integrations.listWebhooks, currentOrgId && isAdmin ? { organizationId: currentOrgId } : "skip");
  const createWebhook = useMutation(api.integrations.createWebhook);
  const toggleWebhook = useMutation(api.integrations.toggleWebhook);
  const deleteWebhook = useMutation(api.integrations.deleteWebhook);
  const customRoles = useQuery(api.permissions.listCustomRoles, currentOrgId ? { organizationId: currentOrgId } : "skip");
  const createCustomRole = useMutation(api.permissions.createCustomRole);
  const deleteCustomRole = useMutation(api.permissions.deleteCustomRole);
  const assignCustomRole = useMutation(api.permissions.assignCustomRoleToUser);
  const warehousePerms = useQuery(api.permissions.listWarehousePermissions, currentOrgId && isAdmin ? { organizationId: currentOrgId } : "skip");
  const setWarehousePerm = useMutation(api.permissions.setWarehousePermission);
  const removeWarehousePerm = useMutation(api.permissions.removeWarehousePermission);
  const { addToast } = useToast();

  const [savingIndustry, setSavingIndustry] = useState(false);
  const [warnPct, setWarnPct] = useState<string>(() => String(selectedOrganization?.capacityWarningPct ?? 85));
  const [critPct, setCritPct] = useState<string>(() => String(selectedOrganization?.capacityCriticalPct ?? 95));
  const [savingThresholds, setSavingThresholds] = useState(false);

  const [termItem, setTermItem] = useState(() => selectedOrganization?.customDomainConfig?.terms?.item ?? "");
  const [termItems, setTermItems] = useState(() => selectedOrganization?.customDomainConfig?.terms?.items ?? "");
  const [termResource, setTermResource] = useState(() => selectedOrganization?.customDomainConfig?.terms?.resource ?? "");
  const [termWarehouse, setTermWarehouse] = useState(() => selectedOrganization?.customDomainConfig?.terms?.warehouse ?? "");
  const [savingTerms, setSavingTerms] = useState(false);

  const [cfName, setCfName] = useState("");
  const [cfType, setCfType] = useState<"text" | "number" | "boolean" | "select" | "date">("text");
  const [cfCategory, setCfCategory] = useState("");
  const [cfOptions, setCfOptions] = useState("");
  const [cfRequired, setCfRequired] = useState(false);
  const [creatingCf, setCreatingCf] = useState(false);

  const [catName, setCatName] = useState("");
  const [catParentId, setCatParentId] = useState("");
  const [creatingCat, setCreatingCat] = useState(false);

  const [unitName, setUnitName] = useState("");
  const [unitSymbol, setUnitSymbol] = useState("");
  const [unitBaseSymbol, setUnitBaseSymbol] = useState("");
  const [unitFactor, setUnitFactor] = useState("1");
  const [creatingUnit, setCreatingUnit] = useState(false);

  const [ruleDrafts, setRuleDrafts] = useState<Record<string, { enabled?: boolean; threshold?: string }>>({});
  const [savingRule, setSavingRule] = useState<string | null>(null);

  const [keyName, setKeyName] = useState("");
  const [keyScopes, setKeyScopes] = useState("items:read,movements:read");
  const [creatingKey, setCreatingKey] = useState(false);
  const [revealedKey, setRevealedKey] = useState<string | null>(null);

  const [whUrl, setWhUrl] = useState("");
  const [whEvents, setWhEvents] = useState("stock.low,allocation.created,po.received");
  const [creatingWh, setCreatingWh] = useState(false);
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);

  const [crName, setCrName] = useState("");
  const [crPerms, setCrPerms] = useState("items:write,allocations:write,reports:read");
  const [creatingCr, setCreatingCr] = useState(false);

  const [wpUserId, setWpUserId] = useState("");
  const [wpWarehouseId, setWpWarehouseId] = useState("");
  const [wpCanRead, setWpCanRead] = useState(true);
  const [wpCanWrite, setWpCanWrite] = useState(true);
  const [savingWp, setSavingWp] = useState(false);

  const [locale, setLocale] = useState(() => selectedOrganization?.locale ?? "en");
  const [currency, setCurrency] = useState(() => selectedOrganization?.currency ?? "USD");
  const [timezone, setTimezone] = useState(() => selectedOrganization?.timezone ?? "UTC");
  const [valuationMethod, setValuationMethod] = useState<"FIFO" | "FEFO" | "WEIGHTED_AVG">(
    () => selectedOrganization?.valuationMethod ?? "FIFO"
  );
  const [savingRegional, setSavingRegional] = useState(false);

  const [email, setEmail] = useState("");
  const [newRole, setNewRole] = useState<Role>("OPERATOR");
  const [adding, setAdding] = useState(false);
  const [tab, setTab] = useState<"members" | "access" | "general" | "regional" | "terminology" | "categories" | "units" | "fields" | "alerts" | "integrations">(mode === "settings" ? "general" : "members");
  const [removeTarget, setRemoveTarget] = useState<{ _id: Id<"users">; name?: string; email: string } | null>(null);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setAdding(true);
    try {
      if (!currentOrgId) return;
      await sendInvite({ organizationId: currentOrgId, email, role: newRole });
      addToast(t("team.invite.sent", { email: email.trim() }), "success");
      setEmail("");
    } catch (err) {
      addToast(getFriendlyErrorMessage(err), "error");
    } finally {
      setAdding(false);
    }
  }

  async function handleRoleChange(userId: Id<"users">, role: Role) {
    try {
      await updateRole({ userId, role });
      addToast(t("team.roleUpdated"), "success");
    } catch (err) {
      addToast(getFriendlyErrorMessage(err), "error");
    }
  }

  async function handleRemove() {
    if (!removeTarget) return;
    try {
      await removeUser({ userId: removeTarget._id });
      addToast(t("team.memberRemoved"), "success");
    } catch (err) {
      addToast(getFriendlyErrorMessage(err), "error");
    }
  }

  async function handleIndustryChange(industry: IndustryProfile) {
    if (!currentOrgId) return;
    setSavingIndustry(true);
    try {
      await updateOrganization({ id: currentOrgId, industry });
      addToast(t("team.industryUpdated", { label: INDUSTRY_PRESETS[industry].label }), "success");
    } catch (err) {
      addToast(getFriendlyErrorMessage(err), "error");
    } finally {
      setSavingIndustry(false);
    }
  }

  async function handleSaveThresholds(e: React.FormEvent) {
    e.preventDefault();
    if (!currentOrgId) return;
    setSavingThresholds(true);
    try {
      await updateOrganization({
        id: currentOrgId,
        capacityWarningPct: Number(warnPct),
        capacityCriticalPct: Number(critPct),
      });
      addToast(t("team.capacityAlertThresholdsUpdated"), "success");
    } catch (err) {
      addToast(getFriendlyErrorMessage(err), "error");
    } finally {
      setSavingThresholds(false);
    }
  }

  async function handleSaveTerms(e: React.FormEvent) {
    e.preventDefault();
    if (!currentOrgId) return;
    setSavingTerms(true);
    try {
      await updateOrganization({
        id: currentOrgId,
        customDomainConfig: {
          ...selectedOrganization?.customDomainConfig,
          terms: {
            item: termItem.trim() || undefined,
            items: termItems.trim() || undefined,
            resource: termResource.trim() || undefined,
            warehouse: termWarehouse.trim() || undefined,
          },
        },
      });
      addToast(t("team.customTerminologySaved"), "success");
    } catch (err) {
      addToast(getFriendlyErrorMessage(err), "error");
    } finally {
      setSavingTerms(false);
    }
  }

  async function handleCreateCustomField(e: React.FormEvent) {
    e.preventDefault();
    if (!currentOrgId || !cfName.trim()) return;
    setCreatingCf(true);
    try {
      await createCustomField({
        organizationId: currentOrgId,
        name: cfName.trim(),
        fieldType: cfType,
        category: cfCategory.trim() || undefined,
        options: cfType === "select" ? cfOptions.split(",").map((s) => s.trim()).filter(Boolean) : undefined,
        required: cfRequired,
      });
      setCfName("");
      setCfCategory("");
      setCfOptions("");
      setCfRequired(false);
      addToast(t("customFieldsPage.customFieldCreated"), "success");
    } catch (err) {
      addToast(getFriendlyErrorMessage(err), "error");
    } finally {
      setCreatingCf(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={mode === "settings" ? t("nav.settings") : t("nav.team")}
        description={
          mode === "settings"
            ? t("settings.subtitle", { name: selectedOrganization?.name ?? "your organization" })
            : `Members of ${selectedOrganization?.name ?? "your organization"} — your role: ${myRole ?? "…"}`
        }
      />

      {mode === "team" && (
        <Tabs
          ariaLabel={t("ui.teamSections")}
          value={tab}
          onChange={setTab}
          items={[
            { id: "members", label: t("team.tabMembers") },
            { id: "access", label: t("team.tabAccess") },
          ]}
        />
      )}

      {tab === "members" && (
        <>
      <div className="card overflow-hidden">
        <div className="px-5 py-3 border-b border-[var(--border)] flex items-center gap-2">
          <Shield size={14} style={{ color: "var(--accent)" }} aria-hidden="true" />
          <h2 className="text-xs font-semibold text-[var(--text-muted)]">
            {t("team.rolePermissions")}
          </h2>
        </div>
        <div className="divide-y divide-[var(--border)]">
          {ROLES.map((r) => (
            <div key={r} className="px-5 py-2.5 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4 text-xs">
              <span className="font-mono font-semibold text-[var(--text-primary)] w-24 flex-shrink-0">{r}</span>
              <span className="text-[var(--text-secondary)]">{ROLE_HELP[r]}</span>
            </div>
          ))}
        </div>
      </div>

      {isAdmin && (
        <form onSubmit={handleAdd} className="card p-5 space-y-3">
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-full sm:w-80">
              <label htmlFor="team-add-email" className="block text-[13px] font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>
                {t("team.invite.label")} *
              </label>
              <input
                id="team-add-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="input"
              />
            </div>
            <div>
              <label htmlFor="team-add-role" className="block text-[13px] font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>
                {t("team.role")}
              </label>
              <select id="team-add-role" aria-label={t("team.roleForNewTeammate")} value={newRole} onChange={(e) => setNewRole(e.target.value as Role)} className="input w-40">
                {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
            <Button type="submit" variant="primary" loading={adding}>
              <UserPlus size={15} aria-hidden="true" /> {t("team.invite.submit")}
            </Button>
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            {t("team.invite.note")}
          </p>
          {invites && invites.length > 0 && (
            <div className="pt-3 border-t border-[var(--border)]">
              <p className="text-xs font-semibold text-[var(--text-secondary)] mb-2">{t("team.invite.pending")}</p>
              <ul className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-md">
                {invites.map((inv) => (
                  <li key={inv._id} className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span>
                      <span className="font-medium text-[var(--text-primary)]">{inv.email}</span>
                      <span className="ml-2 font-mono text-[var(--text-muted)]">{inv.role}</span>
                      <span className="ml-2 text-[var(--text-muted)]">{t("team.invite.expires", { date: new Date(inv.expiresAt).toLocaleDateString() })}</span>
                    </span>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={async () => {
                        if (!currentOrgId) return;
                        try {
                          await revokeInvite({ organizationId: currentOrgId, inviteId: inv._id });
                          addToast(t("team.invite.revoked"), "success");
                        } catch (err) {
                          addToast(getFriendlyErrorMessage(err), "error");
                        }
                      }}
                    >
                      {t("team.invite.revoke")}
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </form>
      )}

      {members === undefined ? (
        <SkeletonTable rows={4} cols={3} />
      ) : members.length === 0 ? (
        <EmptyState icon={<Users size={28} />} title={t("team.noTeamMembersYet")} description={t("pageText.teamEmpty")} />
      ) : (
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr style={{ borderBottom: "1px solid var(--border)", background: "var(--surface-hover)" }}>
              <th scope="col" className="text-left px-5 py-3.5 text-[12px] font-semibold " style={{ color: "var(--text-muted)" }}>{t("allocationDetail.name")}</th>
              <th scope="col" className="text-left px-5 py-3.5 text-[12px] font-semibold " style={{ color: "var(--text-muted)" }}>{t("team.email")}</th>
              <th scope="col" className="text-left px-5 py-3.5 text-[12px] font-semibold " style={{ color: "var(--text-muted)" }}>{t("team.role")}</th>
              <th scope="col" className="text-left px-5 py-3.5 text-[12px] font-semibold " style={{ color: "var(--text-muted)" }}>{t("team.customRole")}</th>
              <th scope="col" className="px-5 py-3.5"><span className="sr-only">{t("common.actions")}</span></th>
            </tr>
          </thead>
          <tbody>
            {members.map((u) => {
              const isMe = u._id === me?._id;
              return (
                <tr key={u._id} className="table-row" style={{ borderBottom: "1px solid var(--border-light)" }}>
                  <td className="px-5 py-4 font-medium text-[var(--text-primary)]">
                    {u.name || "—"} {isMe && <span className="text-xs text-[var(--text-muted)]">(you)</span>}
                  </td>
                  <td className="px-5 py-4 text-[var(--text-secondary)]">{u.email}</td>
                  <td className="px-5 py-4">
                    {isAdmin ? (
                      <select
                        value={u.role}
                        onChange={(e) => handleRoleChange(u._id, e.target.value as Role)}
                        className="input py-1 w-36"
                        aria-label={`Role for ${u.email}`}
                      >
                        {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                      </select>
                    ) : (
                      <span className="text-xs font-semibold">{u.role}</span>
                    )}
                  </td>
                  <td className="px-5 py-4">
                    {isAdmin ? (
                      <select
                        value={u.customRoleId ?? ""}
                        onChange={(e) => {
                          const val = e.target.value;
                          assignCustomRole({
                            userId: u._id,
                            customRoleId: val ? (val as Id<"customRoles">) : undefined,
                          })
                            .then(() => addToast(t("team.customRoleUpdated"), "success"))
                            .catch((err) => addToast(getFriendlyErrorMessage(err), "error"));
                        }}
                        className="input py-1 w-40 text-xs"
                        aria-label={`Custom role for ${u.email}`}
                      >
                        <option value="">{t("lots.none")}</option>
                        {(customRoles ?? []).map((cr) => (
                          <option key={cr._id} value={cr._id}>{cr.name}</option>
                        ))}
                      </select>
                    ) : (
                      <span className="text-xs text-[var(--text-muted)]">
                        {customRoles?.find((cr) => cr._id === u.customRoleId)?.name ?? "—"}
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-4 text-right">
                    {isAdmin && !isMe && (
                      <button onClick={() => setRemoveTarget(u)} aria-label={`Remove ${u.email}`} className="text-xs text-[var(--status-danger-text)] hover:underline">
                        {t("warehouses.remove")}
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        </div>
      </div>
      )}

        </>
      )}

      {tab === "access" && (
        <>
      {isAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Custom Roles */}
          <div className="card overflow-hidden">
            <div className="px-5 py-3 border-b border-[var(--border)] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Shield size={14} style={{ color: "var(--accent)" }} aria-hidden="true" />
                <h2 className="text-xs font-semibold text-[var(--text-muted)]">
                  {t("team.customRoles")}
                </h2>
              </div>
              <span className="text-xs text-[var(--text-muted)]">{customRoles?.length ?? 0} roles</span>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!currentOrgId || !crName.trim()) return;
                const perms = crPerms.split(",").map((p) => p.trim()).filter(Boolean);
                setCreatingCr(true);
                try {
                  await createCustomRole({
                    organizationId: currentOrgId,
                    name: crName.trim(),
                    permissions: perms,
                  });
                  setCrName("");
                  addToast(t("team.customRoleCreated"), "success");
                } catch (err) {
                  addToast(getFriendlyErrorMessage(err), "error");
                } finally {
                  setCreatingCr(false);
                }
              }}
              className="p-4 border-b border-[var(--border)] flex flex-wrap items-end gap-2"
            >
              <input type="text" required value={crName} onChange={(e) => setCrName(e.target.value)} placeholder={t("team.roleNameEGFloor")} className="input text-xs flex-1 min-w-[130px]" aria-label={t("team.customRoleName")} />
              <input type="text" value={crPerms} onChange={(e) => setCrPerms(e.target.value)} placeholder={t("team.permissionsCommaSeparated")} className="input text-xs flex-1 min-w-[160px]" aria-label={t("team.customRolePermissions")} />
              <Button type="submit" variant="secondary" loading={creatingCr}>{t("team.addRole")}</Button>
            </form>
            {customRoles && customRoles.length > 0 && (
              <div className="divide-y divide-[var(--border)]">
                {customRoles.map((role) => (
                  <div key={role._id} className="px-5 py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-medium text-[var(--text-primary)]">{role.name}</p>
                      <p className="text-[11px] text-[var(--text-muted)]">{role.permissions.join(", ") || "No permissions"}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteCustomRole({ id: role._id }).then(() => addToast(t("team.customRoleDeleted"), "info")).catch((err) => addToast(getFriendlyErrorMessage(err), "error"))}
                      className="text-[var(--status-danger-text)] hover:underline flex items-center gap-1"
                    >
                      <Trash2 size={12} /> {t("warehouses.remove")}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Per-Warehouse Permissions */}
          <div className="card overflow-hidden">
            <div className="px-5 py-3 border-b border-[var(--border)] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Lock size={14} style={{ color: "var(--accent)" }} aria-hidden="true" />
                <h2 className="text-xs font-semibold text-[var(--text-muted)]">
                  {t("team.warehousePermissions")}
                </h2>
              </div>
              <span className="text-xs text-[var(--text-muted)]">{warehousePerms?.length ?? 0} overrides</span>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!currentOrgId || !wpUserId || !wpWarehouseId) return;
                setSavingWp(true);
                try {
                  await setWarehousePerm({
                    organizationId: currentOrgId,
                    userId: wpUserId as Id<"users">,
                    warehouseId: wpWarehouseId as Id<"warehouses">,
                    canRead: wpCanRead,
                    canWrite: wpCanWrite,
                  });
                  addToast(t("team.warehousePermissionSaved"), "success");
                } catch (err) {
                  addToast(getFriendlyErrorMessage(err), "error");
                } finally {
                  setSavingWp(false);
                }
              }}
              className="p-4 border-b border-[var(--border)] flex flex-wrap items-center gap-2"
            >
              <select required value={wpUserId} onChange={(e) => setWpUserId(e.target.value)} className="input text-xs flex-1 min-w-[130px]" aria-label={t("team.userForWarehousePermission")}>
                <option value="">{t("team.selectTeammate")}</option>
                {(members ?? []).map((m) => <option key={m._id} value={m._id}>{m.name || m.email}</option>)}
              </select>
              <select required value={wpWarehouseId} onChange={(e) => setWpWarehouseId(e.target.value)} className="input text-xs flex-1 min-w-[130px]" aria-label={t("team.warehouseForPermission")}>
                <option value="">{t("team.selectWarehouse")}</option>
                {warehouses.map((w) => <option key={w._id} value={w._id}>{w.name}</option>)}
              </select>
              <label className="flex items-center gap-1 text-xs text-[var(--text-secondary)]">
                <input type="checkbox" checked={wpCanRead} onChange={(e) => setWpCanRead(e.target.checked)} /> {t("team.read")}
              </label>
              <label className="flex items-center gap-1 text-xs text-[var(--text-secondary)]">
                <input type="checkbox" checked={wpCanWrite} onChange={(e) => setWpCanWrite(e.target.checked)} /> {t("team.write")}
              </label>
              <Button type="submit" variant="secondary" loading={savingWp}>{t("common.save")}</Button>
            </form>
            {warehousePerms && warehousePerms.length > 0 && (
              <div className="divide-y divide-[var(--border)]">
                {warehousePerms.map((wp) => {
                  const u = members?.find((m) => m._id === wp.userId);
                  const w = warehouses.find((wh) => wh._id === wp.warehouseId);
                  return (
                    <div key={wp._id} className="px-5 py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-medium text-[var(--text-primary)]">{u?.name || u?.email || "User"}</span>
                        <span className="text-[var(--text-muted)]"> → {w?.name || "Warehouse"} </span>
                        <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                          ({wp.canRead ? "R" : "-"}{wp.canWrite ? "W" : "-"})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          currentOrgId &&
                          removeWarehousePerm({
                            organizationId: currentOrgId,
                            userId: wp.userId,
                            warehouseId: wp.warehouseId,
                          })
                            .then(() => addToast(t("team.overrideRemoved"), "info"))
                            .catch((err) => addToast(getFriendlyErrorMessage(err), "error"))
                        }
                        className="text-[var(--status-danger-text)] hover:underline flex items-center gap-1"
                      >
                        <Trash2 size={12} /> {t("warehouses.remove")}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

        </>
      )}

      {mode === "settings" && (
        <div className="grid gap-6 md:grid-cols-[13rem_minmax(0,1fr)]">
          <nav aria-label={t("settings.sections")} className="flex gap-1 overflow-x-auto md:flex-col md:overflow-visible md:sticky md:top-20 md:self-start">
            <button
              type="button"
              onClick={() => setTab("general")}
              aria-current={tab === "general" ? "page" : undefined}
              className={`whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors ${tab === "general" ? "bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-strong)]" : "border border-transparent text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"}`}>
              {t("settings.general")}
            </button>
            <button
              type="button"
              onClick={() => setTab("regional")}
              aria-current={tab === "regional" ? "page" : undefined}
              className={`whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors ${tab === "regional" ? "bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-strong)]" : "border border-transparent text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"}`}>
              {t("settings.regional")}
            </button>
            <button
              type="button"
              onClick={() => setTab("terminology")}
              aria-current={tab === "terminology" ? "page" : undefined}
              className={`whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors ${tab === "terminology" ? "bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-strong)]" : "border border-transparent text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"}`}>
              {t("settings.terminology")}
            </button>
            <button
              type="button"
              onClick={() => setTab("categories")}
              aria-current={tab === "categories" ? "page" : undefined}
              className={`whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors ${tab === "categories" ? "bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-strong)]" : "border border-transparent text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"}`}>
              {t("settings.categories")}
            </button>
            <button
              type="button"
              onClick={() => setTab("units")}
              aria-current={tab === "units" ? "page" : undefined}
              className={`whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors ${tab === "units" ? "bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-strong)]" : "border border-transparent text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"}`}>
              {t("settings.units")}
            </button>
            <button
              type="button"
              onClick={() => setTab("fields")}
              aria-current={tab === "fields" ? "page" : undefined}
              className={`whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors ${tab === "fields" ? "bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-strong)]" : "border border-transparent text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"}`}>
              {t("settings.itemFields")}
            </button>
            <button
              type="button"
              onClick={() => setTab("alerts")}
              aria-current={tab === "alerts" ? "page" : undefined}
              className={`whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors ${tab === "alerts" ? "bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-strong)]" : "border border-transparent text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"}`}>
              {t("settings.alerts")}
            </button>
            <button
              type="button"
              onClick={() => setTab("integrations")}
              aria-current={tab === "integrations" ? "page" : undefined}
              className={`whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors ${tab === "integrations" ? "bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-strong)]" : "border border-transparent text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"}`}>
              {t("settings.integrations")}
            </button>
          </nav>
          <div className="space-y-5 min-w-0">
            {tab === "general" && (
              <>
      <div className="card overflow-hidden">
        <div className="px-5 py-3 border-b border-[var(--border)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Building2 size={14} style={{ color: "var(--accent)" }} aria-hidden="true" />
            <h2 className="text-xs font-semibold text-[var(--text-muted)]">
              {t("team.industryProfile")}
            </h2>
          </div>
          <span className="text-xs text-[var(--text-muted)]">
            {isAdmin ? "Configures terminology, statuses & resource types" : "Configured by Admin"}
          </span>
        </div>
        <div className="p-5 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
          <div>
            <p className="text-sm font-medium text-[var(--text-primary)]">
              {INDUSTRY_PRESETS[selectedOrganization?.industry ?? "AGRICULTURE"].label}
            </p>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              {INDUSTRY_PRESETS[selectedOrganization?.industry ?? "AGRICULTURE"].description}
            </p>
          </div>
          {isAdmin && (
            <select
              aria-label={t("team.industryProfile2")}
              className="input w-full sm:w-64"
              disabled={savingIndustry}
              value={selectedOrganization?.industry ?? "AGRICULTURE"}
              onChange={(e) => handleIndustryChange(e.target.value as IndustryProfile)}
            >
              {(Object.keys(INDUSTRY_PRESETS) as IndustryProfile[]).map((key) => (
                <option key={key} value={key}>
                  {INDUSTRY_PRESETS[key].label}
                </option>
              ))}
            </select>
          )}
        </div>
        {isAdmin && (
          <form onSubmit={handleSaveThresholds} className="px-5 py-3.5 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-3 bg-[var(--surface-subtle)]">
            <div className="text-xs">
              <p className="font-medium text-[var(--text-primary)]">{t("team.capacityAlertThresholds")}</p>
              <p className="text-[var(--text-muted)]">{t("team.triggerWarningAndCriticalAlerts")}</p>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs text-[var(--text-secondary)]">
                {t("team.warn")}
                <input type="number" min={1} max={99} value={warnPct} onChange={(e) => setWarnPct(e.target.value)} className="input w-16 ml-1.5 py-1 text-xs" />
              </label>
              <label className="text-xs text-[var(--text-secondary)]">
                {t("team.crit")}
                <input type="number" min={1} max={100} value={critPct} onChange={(e) => setCritPct(e.target.value)} className="input w-16 ml-1.5 py-1 text-xs" />
              </label>
              <Button type="submit" variant="secondary" disabled={savingThresholds}>
                {savingThresholds ? "Saving…" : "Save"}
              </Button>
            </div>
          </form>
        )}
      </div>
              </>
            )}
            {tab === "regional" && (
              <>
      {isAdmin && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!currentOrgId) return;
            setSavingRegional(true);
            try {
              await updateOrganization({ id: currentOrgId, locale, currency, timezone, valuationMethod });
              addToast(t("team.regionalValuationSettingsSaved"), "success");
            } catch (err) {
              addToast(getFriendlyErrorMessage(err), "error");
            } finally {
              setSavingRegional(false);
            }
          }}
          className="card p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-[var(--text-muted)]">
              {t("team.languageCurrencyTimezone")}
            </h2>
            <Button type="submit" variant="secondary" disabled={savingRegional}>
              {savingRegional ? "Saving…" : "Save regional"}
            </Button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <select value={locale} onChange={(e) => setLocale(e.target.value)} className="input text-xs" aria-label={t("team.organizationLanguage")}>
              <option value="en">English (en)</option>
              <option value="hi">हिन्दी (hi)</option>
            </select>
            <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="input text-xs" aria-label={t("team.organizationCurrency")}>
              <option value="USD">USD ($)</option>
              <option value="INR">INR (₹)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
            </select>
            <select value={timezone} onChange={(e) => setTimezone(e.target.value)} className="input text-xs" aria-label={t("team.organizationTimezone")}>
              <option value="UTC">UTC</option>
              <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
              <option value="America/New_York">America/New_York (EST)</option>
              <option value="Europe/London">Europe/London (GMT)</option>
            </select>
            <select
              value={valuationMethod}
              onChange={(e) => setValuationMethod(e.target.value as "FIFO" | "FEFO" | "WEIGHTED_AVG")}
              className="input text-xs"
              aria-label={t("team.inventoryValuationMethod")}
            >
              <option value="FIFO">{t("team.valuationFifo")}</option>
              <option value="FEFO">{t("team.valuationFefo")}</option>
              <option value="WEIGHTED_AVG">{t("team.valuationWeightedAvg")}</option>
            </select>
          </div>
        </form>
      )}
              </>
            )}
            {tab === "terminology" && (
              <>
      {isAdmin && (
        <form onSubmit={handleSaveTerms} className="card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-[var(--text-muted)]">
              {t("team.customTerminologyOverrides")}
            </h2>
            <Button type="submit" variant="secondary" disabled={savingTerms}>
              {savingTerms ? "Saving…" : "Save terms"}
            </Button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input type="text" value={termItem} onChange={(e) => setTermItem(e.target.value)} placeholder={t("team.itemSingularEGLot")} className="input text-xs" aria-label={t("team.customItemSingularTerm")} />
            <input type="text" value={termItems} onChange={(e) => setTermItems(e.target.value)} placeholder={t("team.itemsPluralEGLots")} className="input text-xs" aria-label={t("team.customItemsPluralTerm")} />
            <input type="text" value={termResource} onChange={(e) => setTermResource(e.target.value)} placeholder={t("team.supplySingular")} className="input text-xs" aria-label={t("team.customResourceSingularTerm")} />
            <input type="text" value={termWarehouse} onChange={(e) => setTermWarehouse(e.target.value)} placeholder={t("team.facilitySingular")} className="input text-xs" aria-label={t("team.customWarehouseSingularTerm")} />
          </div>
        </form>
      )}
              </>
            )}
            {tab === "categories" && (
              <>
      <div className="card overflow-hidden">
        <div className="px-5 py-3 border-b border-[var(--border)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <SlidersHorizontal size={14} style={{ color: "var(--accent)" }} aria-hidden="true" />
            <h2 className="text-xs font-semibold text-[var(--text-muted)]">
              {t("team.itemCategories")}
            </h2>
          </div>
          <span className="text-xs text-[var(--text-muted)]">{categories?.length ?? 0} categories</span>
        </div>
        {isAdmin && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!currentOrgId || !catName.trim()) return;
              setCreatingCat(true);
              try {
                await createCategory({
                  organizationId: currentOrgId,
                  name: catName.trim(),
                  parentId: catParentId ? (catParentId as Id<"itemCategories">) : undefined,
                });
                setCatName("");
                setCatParentId("");
                addToast(t("team.categoryCreated"), "success");
              } catch (err) {
                addToast(getFriendlyErrorMessage(err), "error");
              } finally {
                setCreatingCat(false);
              }
            }}
            className="p-4 border-b border-[var(--border)] flex flex-wrap items-end gap-2.5"
          >
            <input type="text" required value={catName} onChange={(e) => setCatName(e.target.value)} placeholder={t("team.categoryNameEGElectronics")} className="input text-xs w-48" aria-label={t("team.categoryName")} />
            <select value={catParentId} onChange={(e) => setCatParentId(e.target.value)} className="input text-xs w-44" aria-label={t("team.parentCategory")}>
              <option value="">{t("team.topLevelCategory")}</option>
              {(categories ?? []).map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
            </select>
            <Button type="submit" variant="secondary" loading={creatingCat}>{t("team.addCategory")}</Button>
          </form>
        )}
        {categories && categories.length > 0 && (
          <div className="divide-y divide-[var(--border)]">
            {categories.map((c) => {
              const parentName = c.parentId ? categories.find((p) => p._id === c.parentId)?.name : undefined;
              return (
                <div key={c._id} className="px-5 py-2.5 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-[var(--text-primary)]">{c.name}</span>
                    {parentName && <span className="text-[var(--text-muted)]">↳ under {parentName}</span>}
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => deleteCategory({ id: c._id }).then(() => addToast(t("team.categoryRemoved"), "info")).catch((err) => addToast(getFriendlyErrorMessage(err), "error"))}
                      className="text-[var(--status-danger-text)] hover:underline flex items-center gap-1"
                    >
                      <Trash2 size={12} /> {t("warehouses.remove")}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
              </>
            )}
            {tab === "units" && (
              <>
      <div className="card overflow-hidden">
        <div className="px-5 py-3 border-b border-[var(--border)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <SlidersHorizontal size={14} style={{ color: "var(--accent)" }} aria-hidden="true" />
            <h2 className="text-xs font-semibold text-[var(--text-muted)]">
              {t("team.unitsOfMeasure")}
            </h2>
          </div>
          <span className="text-xs text-[var(--text-muted)]">{units?.length ?? 0} units</span>
        </div>
        {isAdmin && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!currentOrgId || !unitName.trim() || !unitSymbol.trim() || !unitBaseSymbol.trim()) return;
              const factor = Number(unitFactor);
              if (!Number.isFinite(factor) || factor <= 0) {
                addToast(t("team.conversionFactorMustBeGreater"), "error");
                return;
              }
              setCreatingUnit(true);
              try {
                await createUnit({
                  organizationId: currentOrgId,
                  name: unitName.trim(),
                  symbol: unitSymbol.trim(),
                  baseUnitSymbol: unitBaseSymbol.trim(),
                  conversionFactor: factor,
                });
                setUnitName("");
                setUnitSymbol("");
                setUnitBaseSymbol("");
                setUnitFactor("1");
                addToast(t("team.unitCreated"), "success");
              } catch (err) {
                addToast(getFriendlyErrorMessage(err), "error");
              } finally {
                setCreatingUnit(false);
              }
            }}
            className="p-4 border-b border-[var(--border)] flex flex-wrap items-end gap-2.5"
          >
            <input type="text" required value={unitName} onChange={(e) => setUnitName(e.target.value)} placeholder={t("team.nameEGTonne")} className="input text-xs w-36" aria-label={t("team.unitName")} />
            <input type="text" required value={unitSymbol} onChange={(e) => setUnitSymbol(e.target.value)} placeholder={t("team.symbolEGT")} className="input text-xs w-28" aria-label={t("team.unitSymbol")} />
            <input type="text" required value={unitBaseSymbol} onChange={(e) => setUnitBaseSymbol(e.target.value)} placeholder={t("team.baseSymbolEGKg")} className="input text-xs w-32" aria-label={t("team.baseUnitSymbol")} />
            <input type="number" step="any" min="0.0001" required value={unitFactor} onChange={(e) => setUnitFactor(e.target.value)} placeholder={t("team.factorEG1000")} className="input text-xs w-28" aria-label={t("team.conversionFactor")} />
            <Button type="submit" variant="secondary" loading={creatingUnit}>{t("team.addUnit")}</Button>
          </form>
        )}
        {units && units.length > 0 && (
          <div className="divide-y divide-[var(--border)]">
            {units.map((u) => (
              <div key={u._id} className="px-5 py-2.5 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-[var(--text-primary)]">{u.name} ({u.symbol})</span>
                  <span className="text-[var(--text-muted)]">1 {u.symbol} = {u.conversionFactor} {u.baseUnitSymbol}</span>
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => deleteUnit({ id: u._id }).then(() => addToast(t("team.unitRemoved"), "info")).catch((err) => addToast(getFriendlyErrorMessage(err), "error"))}
                    className="text-[var(--status-danger-text)] hover:underline flex items-center gap-1"
                  >
                    <Trash2 size={12} /> {t("warehouses.remove")}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
              </>
            )}
            {tab === "fields" && (
              <>
      <div className="card overflow-hidden">
        <div className="px-5 py-3 border-b border-[var(--border)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <SlidersHorizontal size={14} style={{ color: "var(--accent)" }} aria-hidden="true" />
            <h2 className="text-xs font-semibold text-[var(--text-muted)]">
              {t("team.customItemFields")}
            </h2>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-[var(--text-muted)]">{customFields?.length ?? 0} defined</span>
            {isAdmin && (
              <a href="/custom-fields" className="text-xs text-[var(--accent-text)] hover:underline">
                Manage all entities →
              </a>
            )}
          </div>
        </div>
        {isAdmin && (
          <form onSubmit={handleCreateCustomField} className="p-4 border-b border-[var(--border)] flex flex-wrap items-end gap-2.5">
            <input type="text" required value={cfName} onChange={(e) => setCfName(e.target.value)} placeholder={t("team.fieldNameEGLot")} className="input text-xs w-44" aria-label={t("team.customFieldName")} />
            <select value={cfType} onChange={(e) => setCfType(e.target.value as typeof cfType)} className="input text-xs w-28" aria-label={t("team.customFieldType")}>
              <option value="text">{t("team.text")}</option>
              <option value="number">{t("team.number")}</option>
              <option value="boolean">{t("team.yesNo")}</option>
              <option value="select">{t("team.select")}</option>
              <option value="date">{t("itemDetail.date")}</option>
            </select>
            <input type="text" value={cfCategory} onChange={(e) => setCfCategory(e.target.value)} placeholder={t("team.categoryOptional")} className="input text-xs w-36" aria-label={t("team.customFieldCategory")} />
            {cfType === "select" && (
              <input type="text" value={cfOptions} onChange={(e) => setCfOptions(e.target.value)} placeholder={t("team.optionsCommaSeparated")} className="input text-xs w-44" aria-label={t("team.customFieldOptions")} />
            )}
            <label className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)] px-1">
              <input type="checkbox" checked={cfRequired} onChange={(e) => setCfRequired(e.target.checked)} />
              {t("customFieldsPage.required")}
            </label>
            <Button type="submit" variant="secondary" loading={creatingCf}>{t("team.addField")}</Button>
          </form>
        )}
        {customFields && customFields.length > 0 && (
          <div className="divide-y divide-[var(--border)]">
            {customFields.map((f) => (
              <div key={f._id} className="px-5 py-2.5 flex items-center justify-between text-xs">
                <div className="flex items-center gap-3">
                  <span className="font-medium text-[var(--text-primary)]">{f.name}</span>
                  <span className="font-mono text-[var(--text-muted)]">{f.key}</span>
                  <span className="px-1.5 py-0.5 rounded bg-[var(--surface-hover)] text-[var(--text-secondary)]">{f.fieldType}</span>
                  {f.category && <span className="text-[var(--text-muted)]">{t("team.category")} {f.category}</span>}
                  {f.required && <span className="text-[var(--status-danger-text)] font-medium">{t("customFieldsPage.required")}</span>}
                </div>
                {isAdmin && (
                  <button type="button" onClick={() => deleteCustomField({ id: f._id })} className="text-[var(--status-danger-text)] hover:underline flex items-center gap-1" aria-label={`Delete custom field ${f.name}`}>
                    <Trash2 size={12} /> {t("warehouses.remove")}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
              </>
            )}
            {tab === "alerts" && (
              <>
      <div className="card overflow-hidden">
        <div className="px-5 py-3 border-b border-[var(--border)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell size={14} style={{ color: "var(--accent)" }} aria-hidden="true" />
            <h2 className="text-xs font-semibold text-[var(--text-muted)]">
              {t("team.alertRules")}
            </h2>
          </div>
          <span className="text-xs text-[var(--text-muted)]">
            {canManage ? "Managers & Admins can configure" : "Read-only"}
          </span>
        </div>
        <div className="divide-y divide-[var(--border)]">
          {(
            [
              { type: "EXPIRY_WINDOW", get label() { return i18n.t("team.expiryWindowDays"); }, defaultThreshold: 14 },
              { type: "OVERDUE_PO", get label() { return i18n.t("team.overduePurchaseOrderDays"); }, defaultThreshold: 7 },
              { type: "LOW_STOCK", get label() { return i18n.t("team.lowStockThreshold"); }, defaultThreshold: 100 },
              { type: "CAPACITY", get label() { return i18n.t("team.capacityWarning"); }, defaultThreshold: 85 },
            ] as const
          ).map((def) => {
            const existing = alertRules?.find((r) => r.ruleType === def.type);
            const draft = ruleDrafts[def.type];
            const enabled = draft?.enabled ?? existing?.enabled ?? true;
            const thresholdStr = draft?.threshold ?? String(existing?.thresholdValue ?? def.defaultThreshold);
            return (
              <div key={def.type} className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-3 min-w-[200px]">
                  <input
                    type="checkbox"
                    checked={enabled}
                    disabled={!canManage}
                    onChange={(e) =>
                      setRuleDrafts((p) => ({
                        ...p,
                        [def.type]: { ...p[def.type], enabled: e.target.checked },
                      }))
                    }
                    aria-label={`Enable ${def.label}`}
                  />
                  <div>
                    <p className="font-medium text-[var(--text-primary)]">{def.label}</p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {existing ? "Configured" : `Default (${def.defaultThreshold})`}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    step="any"
                    disabled={!canManage}
                    value={thresholdStr}
                    onChange={(e) =>
                      setRuleDrafts((p) => ({
                        ...p,
                        [def.type]: { ...p[def.type], threshold: e.target.value },
                      }))
                    }
                    className="input text-xs w-24 py-1"
                    aria-label={`${def.label} threshold`}
                  />
                  {canManage && (
                    <Button
                      type="button"
                      variant="secondary"
                      loading={savingRule === def.type}
                      onClick={async () => {
                        if (!currentOrgId) return;
                        const val = Number(thresholdStr);
                        if (!Number.isFinite(val) || val <= 0) {
                          addToast(t("team.thresholdMustBeGreaterThan"), "error");
                          return;
                        }
                        setSavingRule(def.type);
                        try {
                          await upsertAlertRule({
                            organizationId: currentOrgId,
                            ruleType: def.type,
                            enabled,
                            thresholdValue: val,
                          });
                          addToast(t("team.ruleSaved", { label: def.label }), "success");
                        } catch (err) {
                          addToast(getFriendlyErrorMessage(err), "error");
                        } finally {
                          setSavingRule(null);
                        }
                      }}
                    >
                      {t("common.save")}
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
              </>
            )}
            {tab === "integrations" && (
              <>
      {isAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* API Keys */}
          <div className="card overflow-hidden">
            <div className="px-5 py-3 border-b border-[var(--border)] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Key size={14} style={{ color: "var(--accent)" }} aria-hidden="true" />
                <h2 className="text-xs font-semibold text-[var(--text-muted)]">
                  {t("team.apiKeys")}
                </h2>
              </div>
              <span className="text-xs text-[var(--text-muted)]">{apiKeys?.length ?? 0} keys</span>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!currentOrgId || !keyName.trim()) return;
                const scopes = keyScopes.split(",").map((s) => s.trim()).filter(Boolean);
                setCreatingKey(true);
                try {
                  const res = await createApiKey({
                    organizationId: currentOrgId,
                    name: keyName.trim(),
                    scopes: scopes.length > 0 ? scopes : ["items:read"],
                  });
                  setRevealedKey(res.rawKey);
                  setKeyName("");
                  addToast(t("team.apiKeyCreated"), "success");
                } catch (err) {
                  addToast(getFriendlyErrorMessage(err), "error");
                } finally {
                  setCreatingKey(false);
                }
              }}
              className="p-4 border-b border-[var(--border)] flex flex-wrap items-end gap-2"
            >
              <input type="text" required value={keyName} onChange={(e) => setKeyName(e.target.value)} placeholder={t("team.keyNameEGErp")} className="input text-xs flex-1 min-w-[140px]" aria-label={t("team.apiKeyName")} />
              <input type="text" value={keyScopes} onChange={(e) => setKeyScopes(e.target.value)} placeholder={t("team.scopesCommaSeparated")} className="input text-xs flex-1 min-w-[160px]" aria-label={t("team.apiKeyScopes")} />
              <Button type="submit" variant="secondary" loading={creatingKey}>{t("team.createKey")}</Button>
            </form>
            {revealedKey && (
              <div className="px-4 py-2.5 bg-[var(--status-success-bg)] border-b border-[var(--border)] text-xs space-y-1">
                <p className="font-medium text-[var(--status-success-text)] ">{t("team.copyYourNewApiKey")}</p>
                <div className="flex items-center justify-between gap-2">
                  <code className="font-mono text-[11px] break-all text-[var(--text-primary)]">{revealedKey}</code>
                  <button type="button" onClick={() => setRevealedKey(null)} className="text-[11px] underline text-[var(--text-muted)]">{t("notifications.dismiss")}</button>
                </div>
              </div>
            )}
            {apiKeys && apiKeys.length > 0 && (
              <div className="divide-y divide-[var(--border)]">
                {apiKeys.map((k) => (
                  <div key={k._id} className="px-5 py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-medium text-[var(--text-primary)]">
                        {k.name} <span className="font-mono text-[11px] text-[var(--text-muted)]">({k.keyPrefix}...)</span>
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">{k.scopes.join(", ")}</p>
                    </div>
                    {k.revokedAt ? (
                      <span className="text-[11px] text-[var(--status-danger-text)] font-medium">{t("team.revoked")}</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => revokeApiKey({ id: k._id }).then(() => addToast(t("team.apiKeyRevoked"), "info")).catch((err) => addToast(getFriendlyErrorMessage(err), "error"))}
                        className="text-[var(--status-danger-text)] hover:underline"
                      >
                        {t("team.revoke")}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Outgoing Webhooks */}
          <div className="card overflow-hidden">
            <div className="px-5 py-3 border-b border-[var(--border)] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Webhook size={14} style={{ color: "var(--accent)" }} aria-hidden="true" />
                <h2 className="text-xs font-semibold text-[var(--text-muted)]">
                  {t("team.outgoingWebhooks")}
                </h2>
              </div>
              <span className="text-xs text-[var(--text-muted)]">{webhooks?.length ?? 0} endpoints</span>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!currentOrgId || !whUrl.trim()) return;
                const events = whEvents.split(",").map((s) => s.trim()).filter(Boolean);
                setCreatingWh(true);
                try {
                  const res = await createWebhook({
                    organizationId: currentOrgId,
                    url: whUrl.trim(),
                    events,
                  });
                  setRevealedSecret(res.secret);
                  setWhUrl("");
                  addToast(t("team.webhookCreated"), "success");
                } catch (err) {
                  addToast(getFriendlyErrorMessage(err), "error");
                } finally {
                  setCreatingWh(false);
                }
              }}
              className="p-4 border-b border-[var(--border)] flex flex-wrap items-end gap-2"
            >
              <input type="url" required value={whUrl} onChange={(e) => setWhUrl(e.target.value)} placeholder="https://example.com/webhook" className="input text-xs flex-1 min-w-[180px]" aria-label={t("team.webhookUrl")} />
              <input type="text" required value={whEvents} onChange={(e) => setWhEvents(e.target.value)} placeholder={t("team.eventsCommaSeparated")} className="input text-xs flex-1 min-w-[160px]" aria-label={t("team.webhookEvents")} />
              <Button type="submit" variant="secondary" loading={creatingWh}>{t("team.addWebhook")}</Button>
            </form>
            {revealedSecret && (
              <div className="px-4 py-2.5 bg-[var(--status-success-bg)] border-b border-[var(--border)] text-xs space-y-1">
                <p className="font-medium text-[var(--status-success-text)] ">{t("team.signingSecretShownOnce")}</p>
                <div className="flex items-center justify-between gap-2">
                  <code className="font-mono text-[11px] break-all text-[var(--text-primary)]">{revealedSecret}</code>
                  <button type="button" onClick={() => setRevealedSecret(null)} className="text-[11px] underline text-[var(--text-muted)]">{t("notifications.dismiss")}</button>
                </div>
              </div>
            )}
            {webhooks && webhooks.length > 0 && (
              <div className="divide-y divide-[var(--border)]">
                {webhooks.map((w) => (
                  <div key={w._id} className="px-5 py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-mono text-[11px] truncate text-[var(--text-primary)]">{w.url}</p>
                      <p className="text-[11px] text-[var(--text-muted)] truncate">{w.events.join(", ")}</p>
                    </div>
                    <div className="flex items-center gap-3 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleWebhook({ id: w._id, enabled: !w.enabled }).then(() => addToast(w.enabled ? "Webhook paused" : "Webhook enabled", "info")).catch((err) => addToast(getFriendlyErrorMessage(err), "error"))}
                        className="text-[var(--accent)] hover:underline"
                      >
                        {w.enabled ? "Enabled" : "Paused"}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteWebhook({ id: w._id }).then(() => addToast(t("team.webhookDeleted"), "info")).catch((err) => addToast(getFriendlyErrorMessage(err), "error"))}
                        className="text-[var(--status-danger-text)] hover:underline flex items-center gap-1"
                      >
                        <Trash2 size={12} /> {t("warehouses.remove")}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
              </>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!removeTarget}
        onClose={() => setRemoveTarget(null)}
        onConfirm={handleRemove}
        title={t("team.removeMember")}
        confirmLabel={t("ui.remove")}
        message={`Remove ${removeTarget?.email} from this organization? Their user record will be deleted; they can sign in again later to start a new organization.`}
      />
    </div>
  );
}
