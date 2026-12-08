import type { Metadata } from "next";
import { headers } from "next/headers";
import SignInPrompt from "@/components/auth/SignInPrompt";
import SessionControls from "@/components/auth/SessionControls";
import { auth } from "@/lib/auth";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Konto" };

/** A short, human-readable device description - the raw user agent is not needed in the view. */
function describeDevice(userAgent: string | null | undefined): string {
  if (!userAgent) return "nieznane urządzenie";
  const browser = /Edg\//.test(userAgent) ? "Edge" : /Firefox\//.test(userAgent) ? "Firefox" : /Chrome\//.test(userAgent) ? "Chrome" : /Safari\//.test(userAgent) ? "Safari" : "przeglądarka";
  const system = /Windows/.test(userAgent) ? "Windows" : /Android/.test(userAgent) ? "Android" : /iPhone|iPad/.test(userAgent) ? "iOS" : /Mac OS X/.test(userAgent) ? "macOS" : /Linux/.test(userAgent) ? "Linux" : "";
  return system ? `${browser}, ${system}` : browser;
}

// Sessions extension (Lab 09). Lists the user's active sessions WITHOUT tokens or session ids -
// only what a person needs to recognise their devices.
export default async function AccountPage() {
  const requestHeaders = await headers();
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session) {
    return <SignInPrompt title="Konto" text="Zaloguj się, aby zobaczyć swoje konto i aktywne sesje." returnTo="/account" />;
  }

  const sessions = await auth.api.listSessions({ headers: requestHeaders });
  const devices = sessions
    .map((s) => ({
      key: s.id === session.session.id ? "current" : `${s.createdAt.toISOString()}-${s.userAgent ?? ""}`,
      current: s.id === session.session.id,
      device: describeDevice(s.userAgent),
      createdAt: s.createdAt.toISOString(),
      expiresAt: s.expiresAt.toISOString(),
    }))
    .sort((a, b) => Number(b.current) - Number(a.current) || b.createdAt.localeCompare(a.createdAt));

  return (
    <section className="content" aria-labelledby="account-title">
      <h1 id="account-title">Konto</h1>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt className="text-muted">Nazwa</dt>
        <dd className="m-0">{session.user.name}</dd>
        <dt className="text-muted">E-mail</dt>
        <dd className="m-0">{session.user.email}</dd>
      </dl>

      <h2>Aktywne sesje ({devices.length})</h2>
      <ul className="m-0 grid list-none gap-2 p-0">
        {devices.map((d) => (
          <li key={d.key} className="rounded-lg border border-border bg-surface p-3">
            <strong>{d.device}</strong> {d.current && <span className="text-ok text-sm font-semibold">— to urządzenie</span>}
            <br />
            <span className="text-sm text-muted">
              zalogowano {formatDate(d.createdAt)} · wygasa {formatDate(d.expiresAt)}
            </span>
          </li>
        ))}
      </ul>

      <SessionControls otherSessions={devices.length - 1} />
    </section>
  );
}
