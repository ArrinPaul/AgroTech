import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AuthShell, FormMessage } from "../components/auth/AuthShell";
import { errorMessage, verifyEmail } from "../auth/authClient";

export default function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [state, setState] = useState<"working" | "ok" | "error">(token ? "working" : "error");
  const [message, setMessage] = useState(token ? "" : "This verification link is incomplete.");
  const started = useRef(false);

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true; // links are single-use; never submit twice (StrictMode)
    verifyEmail(token)
      .then(() => setState("ok"))
      .catch((err) => {
        setMessage(errorMessage(err));
        setState("error");
      });
  }, [token]);

  return (
    <AuthShell
      eyebrow="Email verification"
      headline="One step left."
      description="Confirming your address keeps your organization and its data tied to a real person."
      title="Verify your email"
      footer={
        <Link to="/login" className="text-[var(--accent-text)] font-semibold hover:underline">
          Go to sign in
        </Link>
      }
    >
      {state === "working" && <p className="text-sm text-[var(--text-secondary)]" role="status">Verifying your link…</p>}
      {state === "ok" && <FormMessage kind="success">Email verified. You can sign in now.</FormMessage>}
      {state === "error" && <FormMessage kind="error">{message} Sign in to request a new verification link.</FormMessage>}
    </AuthShell>
  );
}
