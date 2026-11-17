"use client";

// Small client component: only usePathname() needs the browser router state.
// It receives two props (href, label); the header, layout and catalog stay Server Components
// and no product data is sent to the browser for this highlighting.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { linkState } from "@/lib/navigation";

export default function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const state = linkState(usePathname(), href);

  return (
    <Link
      href={href}
      className={state === "page" ? "active" : state === "section" ? "active section" : undefined}
      aria-current={state === "page" ? "page" : state === "section" ? "true" : undefined}
    >
      {children}
    </Link>
  );
}
