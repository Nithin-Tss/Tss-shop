import { Wordmark } from "@/components/Brand";
import Icon from "./Icon";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ONBOARDING_PATH, STORES_PATH, useSession } from "@/lib/auth";
import { useScrollProgress } from "./hooks";

export function LandingCTA() {
  const navigate = useNavigate();
  const signedIn = Boolean(useSession()?.token);
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const ref = useScrollProgress({ mode: "enter" });

  const submit = (e) => {
    e.preventDefault();
    if (!email.trim()) return setError("Please enter your email address.");
    if (!email.includes("@")) return setError("Please enter a valid email address.");
    setError("");
    navigate(signedIn ? STORES_PATH : ONBOARDING_PATH);
  };

  return (
    <section className="lp-close" ref={ref}>
      <div className="lp-cta">
        <h2 className="display">Open the doors this week.</h2>
        <form onSubmit={submit} noValidate>
          <label htmlFor="lp-cta-email" className="sr-only">
            Your email
          </label>
          <input
            id="lp-cta-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "lp-cta-err" : undefined}
          />
          <button type="submit" className="ticket">
            Start free trial <Icon name="arrow" size={18} stroke={2.2} className="arrow" />
          </button>
        </form>
        {error && (
          <p className="err" id="lp-cta-err" role="alert">
            {error}
          </p>
        )}
        <p className="note">14 days free. No card needed.</p>
      </div>
      <div className="drop" aria-hidden="true">
        <div className="valance" />
      </div>
    </section>
  );
}

const COLUMNS = [
  [
    "Store",
    [
      ["What is TSS Shop", "#"],
      ["Editions", "#"],
      ["Careers", "#"],
      ["Newsroom", "#"],
      ["Sustainability", "#"],
    ],
  ],
  [
    "Ecosystem",
    [
      ["Developer docs", "#"],
      ["Theme store", "#"],
      ["App store", "#"],
      ["Partners", "#"],
    ],
  ],
  [
    "Resources",
    [
      ["Blog", "/blog"],
      ["Guides", "#"],
      ["Free tools", "#"],
      ["Changelog", "#"],
    ],
  ],
  [
    "Support",
    [
      ["Help center", "/contact"],
      ["Community", "#"],
      ["Hire a partner", "#"],
      ["Service status", "#"],
    ],
  ],
];

export function LandingFooter() {
  return (
    <footer className="lp-footer">
      <div className="wrap">
        <div className="cols">
          <div>
            <p className="brand">
              <Wordmark tone="paper" markSize={44} />
            </p>
            <p>Commerce software for shops that would rather sell than configure.</p>
          </div>
          {COLUMNS.map(([title, links]) => (
            <div key={title}>
              <h4>{title}</h4>
              <ul>
                {links.map(([label, href]) => (
                  <li key={label}>
                    <a href={href}>{label}</a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="bottom">
          <span>&copy; {new Date().getFullYear()} TSS Shop. Australia, English.</span>
          <div>
            <a href="/terms">Terms</a>
            <a href="/privacy">Privacy</a>
            <a href="/sitemap.xml">Sitemap</a>
          </div>
        </div>
      </div>
    </footer>
  );
}
