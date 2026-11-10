import { SITE } from "@/lib/site";

export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <p>
        © 2026 {SITE.name} · {SITE.author}, {SITE.group}
      </p>
      <p>{SITE.course}</p>
    </footer>
  );
}
