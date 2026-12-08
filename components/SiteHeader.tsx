import Link from "next/link";
import { NAV_LINKS, SITE } from "@/lib/site";
import UserMenu from "./auth/UserMenu";
import NavLink from "./NavLink";

export default function SiteHeader() {
  return (
    <header className="site-header">
      <p className="site-logo">
        <Link href="/">{SITE.name}</Link>
      </p>
      <nav aria-label="Główna nawigacja">
        <ul className="nav-list">
          {NAV_LINKS.map((link) => (
            <li key={link.href}>
              <NavLink href={link.href}>{link.label}</NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <UserMenu />
    </header>
  );
}
