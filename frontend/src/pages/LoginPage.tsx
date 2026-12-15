import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AuthShell, FormMessage } from "../components/auth/AuthShell";
import { Button, Input } from "../components/ui";
import { useAuth } from "../auth/authContext";
import { errorCode, errorMessage, resendVerification } from "../auth/authClient";

export default function LoginPage() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    setNeedsVerification(false);
    try {
      await signIn(email, password);
      navigate("/", { replace: true });
    } catch (err) {
      setNeedsVerification(errorCode(err) === "EMAIL_NOT_VERIFIED");
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function onResend() {
    try {
      await resendVerification(email);
      setNotice("If that account needs verification, a new link is on its way.");
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <AuthShell
      eyebrow="Inventory and warehouse ledger"
      headline="Capacity, stock, and orders in one ledger."
      description="Monitor facilities, lots, and supplies with real-time capacity checks and a complete audit trail."
      title="Sign in"
      subtitle="Enter your account credentials to open your organization workspace."
      footer={
        <>
          New here?{" "}
          <Link to="/sign-up" className="text-[var(--accent-text)] font-semibold hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Input label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Input
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error && <FormMessage kind="error">{error}</FormMessage>}
        {notice && <FormMessage kind="success">{notice}</FormMessage>}
        {needsVerification && (
          <Button variant="secondary" onClick={onResend} className="w-full">
            Resend verification email
          </Button>
        )}
        <Button type="submit" variant="primary" loading={busy} className="w-full" disabled={!email || !password}>
          Sign in
        </Button>
        <p className="text-center text-xs">
          <Link to="/forgot-password" className="text-[var(--accent-text)] font-semibold hover:underline">
            Forgot your password?
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
