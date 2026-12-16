import { useTranslation } from "react-i18next";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { AuthShell, FormMessage } from "../components/auth/AuthShell";
import { Button, Input } from "../components/ui";
import { errorMessage, requestPasswordReset } from "../auth/authClient";

export default function ForgotPasswordPage() {
  const { t } = useTranslation();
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
      eyebrow={t("auth.forgot.eyebrow")}
      headline={t("auth.forgot.headline")}
      description={t("auth.forgot.description")}
      title={t("auth.forgot.title")}
      subtitle={t("auth.forgot.subtitle")}
      footer={
        <Link to="/login" className="text-[var(--accent-text)] font-semibold hover:underline">
          {t("auth.forgot.back")}
        </Link>
      }
    >
      {sent ? (
        <FormMessage kind="success">{t("auth.forgot.sent", { email })}</FormMessage>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <Input label={t("auth.fields.email")} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          {error && <FormMessage kind="error">{error}</FormMessage>}
          <Button type="submit" variant="primary" loading={busy} className="w-full" disabled={!email}>
            {t("auth.forgot.submit")}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
