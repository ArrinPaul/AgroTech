import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { AuthShell, FormMessage } from "../components/auth/AuthShell";
import { Button, Input } from "../components/ui";
import { errorMessage, requestPasswordReset } from "../auth/authClient";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await requestPasswordReset(email);
      setSent(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      eyebrow="Account recovery"
      headline="Get back into your workspace."
      description="We email a single-use link that lets you choose a new password. Accounts moved from the old sign-in use this to set their first password."
      title="Reset your password"
      subtitle="Enter the email you signed up with."
      footer={
        <Link to="/login" className="text-[var(--accent-text)] font-semibold hover:underline">
          Back to sign in
        </Link>
      }
    >
      {sent ? (
        <FormMessage kind="success">If an account exists for {email}, a reset link is on its way. It works once and expires in an hour.</FormMessage>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <Input label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          {error && <FormMessage kind="error">{error}</FormMessage>}
          <Button type="submit" variant="primary" loading={busy} className="w-full" disabled={!email}>
            Send reset link
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
