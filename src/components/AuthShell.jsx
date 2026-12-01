import { Link } from "react-router-dom";
import { Wordmark } from "@/components/Brand";
import AuthStorefront from "@/components/AuthStorefront";

// Layout for the sign-in and sign-up pages: the form on a white card in TSS colours. From 1024px up, a showcase sits
// beside it (components/AuthStorefront.jsx): TSS's own line and a framed demo store; below that, just the form.
export default function AuthShell({ children }) {
  return (
    <main className="auth-stage">
      <div className="auth-backdrop" aria-hidden="true">
        <span className="auth-backdrop__glow auth-backdrop__glow--a" />
        <span className="auth-backdrop__glow auth-backdrop__glow--b" />
        <span className="auth-backdrop__ring" />
      </div>
      <div className="auth-stage__layer">
        <section className="auth-card">
          <a href="/" className="auth-card__brand" aria-label="TSS Shop home">
            <Wordmark markSize={42} />
          </a>
          <div className="auth-card__body">{children}</div>
          <p className="auth-card__legal">
            <Link to="/terms">Terms</Link>
            <Link to="/privacy">Privacy</Link>
          </p>
        </section>
      </div>
      <AuthStorefront />
    </main>
  );
}
