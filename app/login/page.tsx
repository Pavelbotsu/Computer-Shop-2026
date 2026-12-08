import type { Metadata } from "next";
import { redirect } from "next/navigation";
import SignInButton from "@/components/auth/SignInButton";
import { getCurrentSession } from "@/lib/session";
import { safeReturnPath } from "@/lib/return-path";

export const metadata: Metadata = { title: "Logowanie" };

// Error codes Better Auth appends to errorCallbackURL; anything else gets a generic message.
const ERROR_MESSAGES: Record<string, string> = {
  email_not_found:
    "GitHub nie udostępnił adresu e-mail. Sprawdź, czy aplikacja jest typu OAuth App (zakres user:email) i czy konto GitHub ma zweryfikowany adres.",
  access_denied: "Logowanie zostało anulowane w GitHubie.",
  state_mismatch: "Sesja logowania wygasła lub została przerwana. Spróbuj ponownie.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const returnTo = safeReturnPath(params.next);

  // Already signed in: go straight to the (validated) return path.
  if (await getCurrentSession()) redirect(returnTo);

  const errorCode = typeof params.error === "string" ? params.error : null;
  const errorMessage = errorCode ? (ERROR_MESSAGES[errorCode] ?? "Logowanie nie powiodło się. Spróbuj ponownie.") : null;

  return (
    <section className="content" aria-labelledby="login-title">
      <h1 id="login-title">Logowanie</h1>
      {errorMessage && (
        <p className="notice error" role="alert">
          {errorMessage}
        </p>
      )}
      <p>
        Sklep używa logowania przez GitHub. Prosimy GitHub tylko o podstawowy profil i adres e-mail (zakresy{" "}
        <code>read:user</code>, <code>user:email</code>) — bez dostępu do repozytoriów.
      </p>
      <SignInButton returnTo={returnTo} />
    </section>
  );
}
