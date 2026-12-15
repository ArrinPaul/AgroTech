import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AuthShell, FormMessage } from "../components/auth/AuthShell";
import { Button, Input } from "../components/ui";
import { errorMessage, resetPassword } from "../auth/authClient";

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const mismatch = confirm.length > 0 && confirm !== password;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await resetPassword(token, password);
      setDone(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      eyebrow="Account recovery"
      headline="Choose a new password."
      description="Resetting signs you out everywhere, so every device needs the new password."
      title="Set a new password"
      footer={
        <Link to="/login" className="text-[var(--accent-text)] font-semibold hover:underline">
          Back to sign in
        </Link>
      }
    >
      {!token ? (
        <FormMessage kind="error">This reset link is incomplete. Request a new one from the sign-in page.</FormMessage>
      ) : done ? (
        <FormMessage kind="success">Password updated. You can sign in with it now.</FormMessage>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <Input
            label="New password"
            type="password"
            autoComplete="new-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            hint="At least 10 characters with a letter and a number."
          />
          <Input
            label="Confirm new password"
            type="password"
            autoComplete="new-password"
            required
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            error={mismatch ? "Passwords do not match." : undefined}
          />
          {error && <FormMessage kind="error">{error}</FormMessage>}
          <Button type="submit" variant="primary" loading={busy} className="w-full" disabled={!password || mismatch || !confirm}>
            Update password
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
