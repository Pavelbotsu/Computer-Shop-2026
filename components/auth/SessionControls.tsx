"use client";

// Sign-out variants (sessions extension):
//   signOut()             - deletes only THIS session row; other devices stay signed in,
//   revokeOtherSessions() - deletes every session of the user except this one,
//   revokeSessions()      - deletes every session of the user, including this one.
// The cookie cache is off, so a revoked device is refused on its very next request.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";

type Action = "this" | "others" | "all";

export default function SessionControls({ otherSessions }: { otherSessions: number }) {
  const router = useRouter();
  const [pending, setPending] = useState<Action | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function run(action: Action) {
    setPending(action);
    setMessage(null);
    const { error } =
      action === "this" ? await authClient.signOut() : action === "others" ? await authClient.revokeOtherSessions() : await authClient.revokeSessions();
    setPending(null);
    if (error) {
      setMessage("Nie udało się zakończyć sesji. Spróbuj ponownie.");
      return;
    }
    setMessage(action === "others" ? "Wylogowano pozostałe urządzenia." : "Wylogowano.");
    router.refresh();
  }

  return (
    <div className="mt-4 flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => run("this")} disabled={pending !== null}>
          {pending === "this" ? "Wylogowywanie…" : "Wyloguj to urządzenie"}
        </button>
        <button type="button" onClick={() => run("others")} disabled={pending !== null || otherSessions === 0}>
          {pending === "others" ? "Wylogowywanie…" : `Wyloguj pozostałe urządzenia (${otherSessions})`}
        </button>
        <button type="button" onClick={() => run("all")} disabled={pending !== null}>
          {pending === "all" ? "Wylogowywanie…" : "Wyloguj wszędzie"}
        </button>
      </div>
      {message && (
        <p role="status" className="m-0 text-sm">
          {message}
        </p>
      )}
    </div>
  );
}
