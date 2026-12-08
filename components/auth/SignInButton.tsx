"use client";

// Starts the GitHub OAuth flow. `returnTo` must already be a safe application path
// (lib/return-path.ts); Better Auth also rejects callbackURLs outside the trusted origin.
import { useState } from "react";
import { signIn } from "@/lib/auth-client";

export default function SignInButton({ returnTo, label = "Zaloguj przez GitHub" }: { returnTo: string; label?: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setPending(true);
    setError(null);
    const { error } = await signIn.social({
      provider: "github",
      callbackURL: returnTo,
      // Better Auth appends ?error=<code> on OAuth failures (e.g. no e-mail address available).
      errorCallbackURL: "/login",
    });
    // On success the browser is already navigating to github.com.
    if (error) {
      setError("Nie udało się rozpocząć logowania. Spróbuj ponownie.");
      setPending(false);
    }
  }

  return (
    <span className="inline-flex flex-col gap-1">
      <button type="button" onClick={start} disabled={pending} aria-busy={pending}>
        {pending ? "Przekierowanie do GitHuba…" : label}
      </button>
      {error && (
        <span role="alert" className="text-danger text-sm">
          {error}
        </span>
      )}
    </span>
  );
}
