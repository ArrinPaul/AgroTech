import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Users, UserPlus, Shield, Building2 } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { useOrganization } from "../contexts/OrganizationContext";
import { usePermissions } from "../hooks/usePermissions";
import { useToast } from "../components/Toast";
import ConfirmDialog from "../components/ConfirmDialog";
import EmptyState from "../components/EmptyState";
import { SkeletonTable } from "../components/Skeleton";
import { getFriendlyErrorMessage } from "../utils/errors";
import { PageHeader, Button } from "../components/ui";
import { INDUSTRY_PRESETS } from "../config/domain";
import type { IndustryProfile, Role } from "../types";

const ROLES: Role[] = ["ADMIN", "MANAGER", "OPERATOR"];
const ROLE_HELP: Record<Role, string> = {
  ADMIN: "Everything, including team and roles",
  MANAGER: "Create, edit and delete warehouses, crops and resources",
  OPERATOR: "View data, allocate, adjust stock and update crop status",
};

export default function TeamPage() {
  const { currentOrgId, selectedOrganization } = useOrganization();
  const { isAdmin, role: myRole } = usePermissions();
  const me = useQuery(api.auth.getCurrentUser);
  const members = useQuery(api.users.listUsers, currentOrgId ? { organizationId: currentOrgId } : "skip");
  const updateRole = useMutation(api.users.updateUserRole);
  const removeUser = useMutation(api.users.deleteUser);
  const addMember = useMutation(api.users.addMemberByEmail);
  const updateOrganization = useMutation(api.organizations.updateOrganization);
  const { addToast } = useToast();

  const [savingIndustry, setSavingIndustry] = useState(false);
  const [warnPct, setWarnPct] = useState<string>(() => String(selectedOrganization?.capacityWarningPct ?? 85));
  const [critPct, setCritPct] = useState<string>(() => String(selectedOrganization?.capacityCriticalPct ?? 95));
  const [savingThresholds, setSavingThresholds] = useState(false);

  const [email, setEmail] = useState("");
  const [newRole, setNewRole] = useState<Role>("OPERATOR");
  const [adding, setAdding] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<{ _id: Id<"users">; name?: string; email: string } | null>(null);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setAdding(true);
    try {
      await addMember({ email, role: newRole });
      addToast(`${email} added to ${selectedOrganization?.name ?? "your organization"}`, "success");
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
      addToast("Role updated", "success");
    } catch (err) {
      addToast(getFriendlyErrorMessage(err), "error");
    }
  }

  async function handleRemove() {
    if (!removeTarget) return;
    try {
      await removeUser({ userId: removeTarget._id });
      addToast("Member removed", "success");
    } catch (err) {
      addToast(getFriendlyErrorMessage(err), "error");
    }
  }

  async function handleIndustryChange(industry: IndustryProfile) {
    if (!currentOrgId) return;
    setSavingIndustry(true);
    try {
      await updateOrganization({ id: currentOrgId, industry });
      addToast(`Industry profile updated to ${INDUSTRY_PRESETS[industry].label}`, "success");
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
      addToast("Capacity alert thresholds updated", "success");
    } catch (err) {
      addToast(getFriendlyErrorMessage(err), "error");
    } finally {
      setSavingThresholds(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Team"
        description={`Members of ${selectedOrganization?.name ?? "your organization"} — your role: ${myRole ?? "…"}`}
      />

      <div className="card overflow-hidden">
        <div className="px-5 py-3 border-b border-[var(--border)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Building2 size={14} style={{ color: "var(--accent)" }} aria-hidden="true" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Industry Profile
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
              aria-label="Industry profile"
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
              <p className="font-medium text-[var(--text-primary)]">Capacity Alert Thresholds</p>
              <p className="text-[var(--text-muted)]">Trigger warning and critical alerts per facility utilization %</p>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs text-[var(--text-secondary)]">
                Warn %
                <input type="number" min={1} max={99} value={warnPct} onChange={(e) => setWarnPct(e.target.value)} className="input w-16 ml-1.5 py-1 text-xs" />
              </label>
              <label className="text-xs text-[var(--text-secondary)]">
                Crit %
                <input type="number" min={1} max={100} value={critPct} onChange={(e) => setCritPct(e.target.value)} className="input w-16 ml-1.5 py-1 text-xs" />
              </label>
              <Button type="submit" variant="secondary" disabled={savingThresholds}>
                {savingThresholds ? "Saving…" : "Save"}
              </Button>
            </div>
          </form>
        )}
      </div>

      <div className="card overflow-hidden">
        <div className="px-5 py-3 border-b border-[var(--border)] flex items-center gap-2">
          <Shield size={14} style={{ color: "var(--accent)" }} aria-hidden="true" />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Role Permissions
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
                Add a teammate by email *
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
                Role
              </label>
              <select id="team-add-role" aria-label="Role for new teammate" value={newRole} onChange={(e) => setNewRole(e.target.value as Role)} className="input w-40">
                {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
            <Button type="submit" variant="primary" loading={adding}>
              <UserPlus size={15} aria-hidden="true" /> Add member
            </Button>
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            Invited teammates must have an existing AgroTech account to join this organization.
          </p>
        </form>
      )}

      {members === undefined ? (
        <SkeletonTable rows={4} cols={3} />
      ) : members.length === 0 ? (
        <EmptyState icon={<Users size={28} />} title="No team members yet" description="Members of this organization will appear here." />
      ) : (
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr style={{ borderBottom: "1px solid var(--border)", background: "var(--surface-hover)" }}>
              <th scope="col" className="text-left px-5 py-3.5 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Name</th>
              <th scope="col" className="text-left px-5 py-3.5 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Email</th>
              <th scope="col" className="text-left px-5 py-3.5 text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>Role</th>
              <th scope="col" className="px-5 py-3.5"><span className="sr-only">Actions</span></th>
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
                  <td className="px-5 py-4 text-right">
                    {isAdmin && !isMe && (
                      <button onClick={() => setRemoveTarget(u)} aria-label={`Remove ${u.email}`} className="text-xs text-rose-600 hover:underline">
                        Remove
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

      <ConfirmDialog
        open={!!removeTarget}
        onClose={() => setRemoveTarget(null)}
        onConfirm={handleRemove}
        title="Remove member"
        confirmLabel="Remove"
        message={`Remove ${removeTarget?.email} from this organization? Their user record will be deleted; they can sign in again later to start a new organization.`}
      />
    </div>
  );
}
