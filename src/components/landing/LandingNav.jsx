import { Wordmark } from "@/components/Brand";
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Menu, X } from "lucide-react";
import { ONBOARDING_PATH, STORES_PATH, useSession } from "@/lib/auth";

const links = [
  { name: "Features", href: "#features" },
  { name: "Themes", href: `${ONBOARDING_PATH}?step=themes`, route: true },
  { name: "Pricing", href: "#pricing" },
  { name: "Resources", href: "#resources" },
  { name: "Blog", href: "/blog", route: true },
];

/* The nav is the stall's awning: a green signboard with a striped, scalloped valance that rolls up as you scroll. */
export default function LandingNav() {
  const session = useSession();
  const pathname = useLocation().pathname;
  const profileHref = `/profile?from=${encodeURIComponent(pathname || "/")}`;
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const item = (l, cls) =>
    l.route ? (
      <Link key={l.name} to={l.href} className={cls} onClick={() => setOpen(false)}>
        {l.name}
      </Link>
    ) : (
      <a key={l.name} href={l.href} className={cls} onClick={() => setOpen(false)}>
        {l.name}
      </a>
    );

  return (
    <header className={`lp-awning ${scrolled ? "rolled" : ""}`}>
      <div className="board">
        <a href="#top" className="logo" aria-label="TSS Shop home">
          <Wordmark tone="paper" markSize={30} />
        </a>
        <nav className="links" aria-label="Primary">
          {links.map((l) => item(l))}
        </nav>
        <div className="actions">
          {session ? (
            <Link to={profileHref} className="login">
              {session.name || "My Account"}
            </Link>
          ) : (
            <Link to="/auth/signin" className="login">
              Login
            </Link>
          )}
          <Link to={session?.token ? STORES_PATH : ONBOARDING_PATH} className="ticket ticket-sm">
            {session?.token ? "Your stores" : "Create Store"}
          </Link>
          <button
            type="button"
            className="burger"
            aria-label="Toggle navigation menu"
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? (
              <X className="h-[18px] w-[18px]" strokeWidth={2} />
            ) : (
              <Menu className="h-[18px] w-[18px]" strokeWidth={2} />
            )}
          </button>
        </div>
      </div>
      {open && (
        <div className="sheet">
          {links.map((l) => item(l))}
          {!session && (
            <Link to="/auth/signin" onClick={() => setOpen(false)}>
              Login
            </Link>
          )}
        </div>
      )}
      <div className="valance" aria-hidden="true" />
    </header>
  );
}
