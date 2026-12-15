import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { AuthShell, FormMessage } from "../components/auth/AuthShell";
import { Button, Input } from "../components/ui";
import { errorMessage, signUp } from "../auth/authClient";
import { useAuth } from "../auth/authContext";

const MIN_LENGTH = 10;

export default function SignUpPage() {
  const { signIn } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const weak = password.length > 0 && (password.length < MIN_LENGTH || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await signUp(name, email, password);
      if (res.status === "ready") {
        await signIn(email, password); // verification is switched off for this deployment
      } else {
        setSent(true);
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      eyebrow="Workspace onboarding"
      headline="Set up your warehouse workspace."
      description="Your account starts with an isolated organization where you can manage facilities, stock, and team roles."
      title={sent ? "Check your email" : "Create your account"}
      subtitle={sent ? undefined : "Use a work email. You will confirm it before signing in."}
      footer={
        <>
          Already have an account?{" "}
          <Link to="/login" className="text-[var(--accent-text)] font-semibold hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      {sent ? (
        <FormMessage kind="success">
          If this address can be registered, we sent a verification link to {email}. Open it to finish creating your account.
        </FormMessage>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <Input label="Full name" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} />
          <Input label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <Input
            label="Password"
            type="password"
            autoComplete="new-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            hint={`At least ${MIN_LENGTH} characters with a letter and a number.`}
            error={weak ? "Password is too weak." : undefined}
          />
          {error && <FormMessage kind="error">{error}</FormMessage>}
          <Button type="submit" variant="primary" loading={busy} className="w-full" disabled={!name || !email || !password || weak}>
            Create account
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
