import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Users, UserPlus, Shield, Building2, SlidersHorizontal, Trash2 } from "lucide-react";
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
import { BRAND } from "../config/brand";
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
  const customFields = useQuery(api.customFields.listCustomFields, currentOrgId ? { organizationId: currentOrgId } : "skip");
  const createCustomField = useMutation(api.customFields.createCustomField);
  const deleteCustomField = useMutation(api.customFields.deleteCustomField);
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

  const [locale, setLocale] = useState(() => selectedOrganization?.locale ?? "en");
  const [currency, setCurrency] = useState(() => selectedOrganization?.currency ?? "USD");
  const [timezone, setTimezone] = useState(() => selectedOrganization?.timezone ?? "UTC");
  const [savingRegional, setSavingRegional] = useState(false);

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
      addToast("Custom terminology saved", "success");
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
      addToast("Custom field created", "success");
    } catch (err) {
      addToast(getFriendlyErrorMessage(err), "error");
    } finally {
      setCreatingCf(false);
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

      {isAdmin && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!currentOrgId) return;
            setSavingRegional(true);
            try {
              await updateOrganization({ id: currentOrgId, locale, currency, timezone });
              addToast("Regional settings saved", "success");
            } catch (err) {
              addToast(getFriendlyErrorMessage(err), "error");
            } finally {
              setSavingRegional(false);
            }
          }}
          className="card p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Language, Currency & Timezone
            </h2>
            <Button type="submit" variant="secondary" disabled={savingRegional}>
              {savingRegional ? "Saving…" : "Save Regional"}
            </Button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select value={locale} onChange={(e) => setLocale(e.target.value)} className="input text-xs" aria-label="Organization language">
              <option value="en">English (en)</option>
              <option value="hi">हिन्दी (hi)</option>
            </select>
            <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="input text-xs" aria-label="Organization currency">
              <option value="USD">USD ($)</option>
              <option value="INR">INR (₹)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
            </select>
            <select value={timezone} onChange={(e) => setTimezone(e.target.value)} className="input text-xs" aria-label="Organization timezone">
              <option value="UTC">UTC</option>
              <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
              <option value="America/New_York">America/New_York (EST)</option>
              <option value="Europe/London">Europe/London (GMT)</option>
            </select>
          </div>
        </form>
      )}

      {isAdmin && (
        <form onSubmit={handleSaveTerms} className="card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Custom Terminology Overrides
            </h2>
            <Button type="submit" variant="secondary" disabled={savingTerms}>
              {savingTerms ? "Saving…" : "Save Terms"}
            </Button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input type="text" value={termItem} onChange={(e) => setTermItem(e.target.value)} placeholder="Item singular (e.g. Lot)" className="input text-xs" aria-label="Custom item singular term" />
            <input type="text" value={termItems} onChange={(e) => setTermItems(e.target.value)} placeholder="Items plural (e.g. Lots)" className="input text-xs" aria-label="Custom items plural term" />
            <input type="text" value={termResource} onChange={(e) => setTermResource(e.target.value)} placeholder="Supply singular" className="input text-xs" aria-label="Custom resource singular term" />
            <input type="text" value={termWarehouse} onChange={(e) => setTermWarehouse(e.target.value)} placeholder="Facility singular" className="input text-xs" aria-label="Custom warehouse singular term" />
          </div>
        </form>
      )}

      <div className="card overflow-hidden">
        <div className="px-5 py-3 border-b border-[var(--border)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <SlidersHorizontal size={14} style={{ color: "var(--accent)" }} aria-hidden="true" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Custom Item Fields
            </h2>
          </div>
          <span className="text-xs text-[var(--text-muted)]">{customFields?.length ?? 0} defined</span>
        </div>
        {isAdmin && (
          <form onSubmit={handleCreateCustomField} className="p-4 border-b border-[var(--border)] flex flex-wrap items-end gap-2.5">
            <input type="text" required value={cfName} onChange={(e) => setCfName(e.target.value)} placeholder="Field name (e.g. Lot Grade)" className="input text-xs w-44" aria-label="Custom field name" />
            <select value={cfType} onChange={(e) => setCfType(e.target.value as typeof cfType)} className="input text-xs w-28" aria-label="Custom field type">
              <option value="text">Text</option>
              <option value="number">Number</option>
              <option value="boolean">Yes/No</option>
              <option value="select">Select</option>
              <option value="date">Date</option>
            </select>
            <input type="text" value={cfCategory} onChange={(e) => setCfCategory(e.target.value)} placeholder="Category (optional)" className="input text-xs w-36" aria-label="Custom field category" />
            {cfType === "select" && (
              <input type="text" value={cfOptions} onChange={(e) => setCfOptions(e.target.value)} placeholder="Options (comma-separated)" className="input text-xs w-44" aria-label="Custom field options" />
            )}
            <label className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)] px-1">
              <input type="checkbox" checked={cfRequired} onChange={(e) => setCfRequired(e.target.checked)} />
              Required
            </label>
            <Button type="submit" variant="secondary" loading={creatingCf}>Add Field</Button>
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
                  {f.category && <span className="text-[var(--text-muted)]">Category: {f.category}</span>}
                  {f.required && <span className="text-rose-600 font-medium">Required</span>}
                </div>
                {isAdmin && (
                  <button type="button" onClick={() => deleteCustomField({ id: f._id })} className="text-rose-600 hover:underline flex items-center gap-1" aria-label={`Delete custom field ${f.name}`}>
                    <Trash2 size={12} /> Remove
                  </button>
                )}
              </div>
            ))}
          </div>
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
            Invited teammates must have an existing {BRAND.name} account to join this organization.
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
