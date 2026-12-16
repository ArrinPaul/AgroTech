import { useTranslation } from "react-i18next";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { PageHeader, Button, Input } from "../components/ui";
import { FormMessage } from "../components/auth/AuthShell";
import {
  changePassword,
  errorMessage,
  listSessions,
  requestEmailChange,
  revokeSession,
  signOutEverywhere,
  type AccountSession,
} from "../auth/authClient";
import { useToast } from "../components/Toast";
import { formatDate } from "../i18n";

/** "Chrome on Windows" from a raw user agent; the raw string is never shown. */
function describeDevice(userAgent: string | null, unknown: string): string {
  if (!userAgent) return unknown;
  const browser = /Edg\//.test(userAgent) ? "Edge" : /Firefox\//.test(userAgent) ? "Firefox" : /Chrome\//.test(userAgent) ? "Chrome" : /Safari\//.test(userAgent) ? "Safari" : null;
  const os = /Windows/.test(userAgent) ? "Windows" : /Android/.test(userAgent) ? "Android" : /iPhone|iPad/.test(userAgent) ? "iOS" : /Mac OS X/.test(userAgent) ? "macOS" : /Linux/.test(userAgent) ? "Linux" : null;
  if (browser && os) return `${browser} · ${os}`;
  return browser ?? os ?? unknown;
}

export default function AccountPage() {
  const { t } = useTranslation();
  const { addToast } = useToast();
  const currentUser = useQuery(api.auth.getCurrentUser);

  // Change email
  const [newEmail, setNewEmail] = useState("");
  const [emailPassword, setEmailPassword] = useState("");
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailSent, setEmailSent] = useState(false);

  // Change password
  const [currentPassword, setCurrentPassword] = useState("");
  const [nextPassword, setNextPassword] = useState("");
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Sessions
  const [sessions, setSessions] = useState<AccountSession[] | null>(null);
  const [sessionsError, setSessionsError] = useState<string | null>(null);
  const [everywhereBusy, setEverywhereBusy] = useState(false);

  const loadSessions = useCallback(async () => {
    try {
      setSessions(await listSessions());
      setSessionsError(null);
    } catch (err) {
      setSessionsError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    // Initial fetch from an external system; state updates happen after the await.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadSessions();
  }, [loadSessions]);

  async function onChangeEmail(e: FormEvent) {
    e.preventDefault();
    setEmailBusy(true);
    setEmailError(null);
    try {
      await requestEmailChange(newEmail, emailPassword);
      setEmailSent(true);
      setEmailPassword("");
    } catch (err) {
      setEmailError(errorMessage(err));
    } finally {
      setEmailBusy(false);
    }
  }

  async function onChangePassword(e: FormEvent) {
    e.preventDefault();
    setPasswordBusy(true);
    setPasswordError(null);
    try {
      // Signs this browser out too: every session is revoked server-side.
      await changePassword(currentPassword, nextPassword);
    } catch (err) {
      setPasswordError(errorMessage(err));
      setPasswordBusy(false);
    }
  }

  async function onRevoke(id: string) {
    try {
      await revokeSession(id);
      addToast(t("account.sessions.revoked"), "success");
      await loadSessions();
    } catch (err) {
      addToast(errorMessage(err), "error");
    }
  }

  async function onSignOutEverywhere() {
    setEverywhereBusy(true);
    try {
      await signOutEverywhere();
    } catch (err) {
      addToast(errorMessage(err), "error");
      setEverywhereBusy(false);
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <PageHeader title={t("account.title")} description={t("account.description")} />

      <section className="card p-5 space-y-4" aria-labelledby="account-email">
        <div>
          <h2 id="account-email" className="text-sm font-semibold text-[var(--text-primary)]">{t("account.email.title")}</h2>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            {t("account.email.current")} <span className="font-mono text-[var(--text-secondary)]">{currentUser?.email ?? "—"}</span>
          </p>
        </div>
        {emailSent ? (
          <FormMessage kind="success">{t("account.email.sent", { email: newEmail })}</FormMessage>
        ) : (
          <form onSubmit={onChangeEmail} className="grid grid-cols-1 sm:grid-cols-2 gap-3" noValidate>
            <Input label={t("account.email.new")} type="email" autoComplete="email" required value={newEmail} onChange={(e) => setNewEmail(e.target.value)} />
            <Input label={t("account.email.password")} type="password" autoComplete="current-password" required value={emailPassword} onChange={(e) => setEmailPassword(e.target.value)} />
            {emailError && <div className="sm:col-span-2"><FormMessage kind="error">{emailError}</FormMessage></div>}
            <div className="sm:col-span-2">
              <Button type="submit" variant="primary" loading={emailBusy} disabled={!newEmail || !emailPassword}>
                {t("account.email.submit")}
              </Button>
            </div>
          </form>
        )}
      </section>

      <section className="card p-5 space-y-4" aria-labelledby="account-password">
        <div>
          <h2 id="account-password" className="text-sm font-semibold text-[var(--text-primary)]">{t("account.password.title")}</h2>
          <p className="text-xs text-[var(--text-muted)] mt-1">{t("account.password.note")}</p>
        </div>
        <form onSubmit={onChangePassword} className="grid grid-cols-1 sm:grid-cols-2 gap-3" noValidate>
          <Input label={t("account.password.current")} type="password" autoComplete="current-password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
          <Input label={t("account.password.new")} type="password" autoComplete="new-password" required value={nextPassword} onChange={(e) => setNextPassword(e.target.value)} />
          {passwordError && <div className="sm:col-span-2"><FormMessage kind="error">{passwordError}</FormMessage></div>}
          <div className="sm:col-span-2">
            <Button type="submit" variant="primary" loading={passwordBusy} disabled={!currentPassword || !nextPassword}>
              {t("account.password.submit")}
            </Button>
          </div>
        </form>
      </section>

      <section className="card p-5 space-y-4" aria-labelledby="account-sessions">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="account-sessions" className="text-sm font-semibold text-[var(--text-primary)]">{t("account.sessions.title")}</h2>
            <p className="text-xs text-[var(--text-muted)] mt-1">{t("account.sessions.note")}</p>
          </div>
          <Button type="button" variant="secondary" loading={everywhereBusy} onClick={onSignOutEverywhere}>
            {t("account.sessions.signOutEverywhere")}
          </Button>
        </div>
        {sessionsError && <FormMessage kind="error">{sessionsError}</FormMessage>}
        {!sessions && !sessionsError && <p className="text-xs text-[var(--text-muted)]" role="status">{t("common.loading")}</p>}
        {sessions && sessions.length === 0 && <p className="text-xs text-[var(--text-muted)]">{t("account.sessions.none")}</p>}
        {sessions && sessions.length > 0 && (
          <ul className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-md">
            {sessions.map((s) => (
              <li key={s.id} className="px-3.5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <p className="font-medium text-[var(--text-primary)]">
                    {describeDevice(s.userAgent, t("account.sessions.unknownDevice"))}
                    {s.current && (
                      <span className="ml-2 text-[11px] font-medium px-2 py-0.5 rounded border border-[var(--status-success-border)] bg-[var(--status-success-bg)] text-[var(--status-success-text)] ">
                        {t("account.sessions.thisDevice")}
                      </span>
                    )}
                  </p>
                  <p className="text-[var(--text-muted)]">{t("account.sessions.lastActive", { date: formatDate(s.lastActiveAt) })}</p>
                </div>
                {!s.current && (
                  <Button type="button" variant="secondary" onClick={() => onRevoke(s.id)}>
                    {t("account.sessions.revoke")}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
