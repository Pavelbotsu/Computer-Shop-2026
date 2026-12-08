"use client";

// Session indicator in the header. useSession() asks the server (/api/auth/get-session), so it shows
// the server's view of the session; it is only a UI hint - protected pages and actions re-check the
// session themselves. Client component, so static pages (/, /about) stay static.
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { signOut, useSession } from "@/lib/auth-client";
import SignInButton from "./SignInButton";

const RETURNABLE = /^\/(basket|order-history|account|product-list|catalog)(\/|$)/;

export default function UserMenu() {
  const { data: session, isPending } = useSession();
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  if (isPending) return <p className="user-menu muted" aria-live="polite">Sprawdzanie sesji…</p>;

  if (!session) {
    return (
      <div className="user-menu">
        <SignInButton returnTo={RETURNABLE.test(pathname) ? pathname : "/basket"} />
      </div>
    );
  }

  async function handleSignOut() {
    setSigningOut(true);
    // Deletes the session row on the server and clears the cookie; the cart data stays.
    await signOut();
    setSigningOut(false);
    // Re-render server components (e.g. /basket) so they match the server session immediately.
    router.refresh();
  }

  return (
    <div className="user-menu">
      {session.user.image && (
        <Image src={session.user.image} alt="" width={32} height={32} className="rounded-full" />
      )}
      <span className="user-name">
        Zalogowano: <strong>{session.user.name}</strong>
      </span>
      <Link href="/account">Konto</Link>
      <button type="button" onClick={handleSignOut} disabled={signingOut} aria-busy={signingOut}>
        {signingOut ? "Wylogowywanie…" : "Wyloguj"}
      </button>
    </div>
  );
}
