import { useState } from "react";

/* The assistant proposes a change as an order ticket; the merchant approves it, or hands off to a person. */
function AssistantDemo() {
  const [state, setState] = useState("pending");
  const replay = (
    <button type="button" className="text-btn" onClick={() => setState("pending")}>
      Replay
    </button>
  );
  return (
    <div className="chat" aria-live="polite">
      <p className="msg me">Restock the Autumn collection and rewrite the coat page.</p>
      <p className="msg ai">
        <span className="who">
          <span className="mark" aria-hidden="true">
            <svg viewBox="0 0 24 24">
              <path d="M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z" />
            </svg>
          </span>
          Assistant
        </span>
        I can raise stock on 12 items and draft a new description. Apply these changes?
      </p>
      <div className={`proposal ${state}`}>
        <div className="head">
          <b>Proposed changes</b>
          <span className={`status ${state}`}>
            {state === "pending" && "Awaiting approval"}
            {state === "approved" && "Applied"}
            {state === "declined" && "No changes made"}
            {state === "human" && "With support"}
          </span>
        </div>
        <ul>
          <li>
            <span>Raise stock on 12 items in Autumn</span>
            <span className="qty" data-numeric>
              +12
            </span>
          </li>
          <li>
            <span>Draft a new description for the Wool coat</span>
            <span className="qty">Draft</span>
          </li>
        </ul>
        {state === "pending" && (
          <div className="buttons">
            <button type="button" className="ticket ticket-sm" onClick={() => setState("approved")}>
              Approve
            </button>
            <button type="button" className="text-btn" onClick={() => setState("declined")}>
              Decline
            </button>
            <button type="button" className="text-btn human" onClick={() => setState("human")}>
              Talk to a human
            </button>
          </div>
        )}
        {state === "approved" && (
          <p className="note">
            Done. Stock updated and the draft is saved. {replay}
          </p>
        )}
        {state === "declined" && <p className="note">Nothing was changed. {replay}</p>}
        {state === "human" && (
          <p className="note">
            A support ticket is open with a summary and this chat attached. The reply comes back
            here and by email. {replay}
          </p>
        )}
      </div>
    </div>
  );
}

/* Stock levels as crates that empty with every order */
function StockCrates() {
  const [lvl, setLvl] = useState([72, 41, 88]);
  const names = ["Coats", "Boots", "Bags"];
  return (
    <div className="crates">
      <div className="row">
        {lvl.map((v, i) => (
          <div className={`crate ${v < 25 ? "low" : ""}`} key={names[i]}>
            <div className="fill" style={{ "--v": `${v}%` }} />
            <span className="count" data-numeric>
              {v}
            </span>
            <span className="name">{names[i]}</span>
          </div>
        ))}
      </div>
      <button
        type="button"
        className="text-btn on-dark"
        onClick={() =>
          setLvl((l) =>
            l.map((v) => Math.max(8, Math.min(98, v + Math.round((Math.random() - 0.55) * 40))))
          )
        }
      >
        Simulate an order
      </button>
    </div>
  );
}

function ReportChalk() {
  return (
    <svg className="chalk-line" viewBox="0 0 300 90" preserveAspectRatio="none" aria-hidden="true">
      <path className="axis" d="M2 88 H298" />
      <path
        className="line"
        d="M0 70 C30 60 45 66 70 50 S120 52 150 36 S210 40 240 20 S280 14 300 8"
      />
    </svg>
  );
}

function RoleKeys() {
  const [perms, setPerms] = useState({ orders: true, products: true, reports: false, keys: false });
  const labels = {
    orders: "Manage orders",
    products: "Edit products",
    reports: "View reports",
    keys: "Issue API keys",
  };
  return (
    <div className="keys">
      {Object.entries(labels).map(([k, label]) => (
        <label key={k}>
          {label}
          <input
            type="checkbox"
            checked={perms[k]}
            onChange={() => setPerms((p) => ({ ...p, [k]: !p[k] }))}
          />
          <span className="switch" aria-hidden="true" />
        </label>
      ))}
    </div>
  );
}

function Ticket({ value, label, tilt }) {
  return (
    <li style={{ "--r": tilt }}>
      <span className="price-ticket">
        <b data-numeric>{value}</b>
        <span>{label}</span>
      </span>
    </li>
  );
}

export default function LandingDark() {
  return (
    <section className="lp-counter" id="pricing">
      <div className="wrap">
        <div className="act">
          <div className="act-copy">
            <h2 className="display">Assistant that edits, not just chats</h2>
            <p>
              Ask it to restock a collection or rewrite a product page. It proposes the change; you
              approve it. When it can&apos;t help, one tap hands the chat to a person.
            </p>
          </div>
          <div className="counter-top">
            <AssistantDemo />
          </div>
        </div>

        <div className="shelf-head">
          <h2 className="display">The unglamorous parts, done properly.</h2>
          <p>Try the controls. This is how the real thing behaves.</p>
        </div>

        <div className="shelf">
          <article className="board small-board stock">
            <h3>Inventory you can trust</h3>
            <p>
              Counts move with every order, return and transfer, with an audit trail behind each
              number.
            </p>
            <StockCrates />
          </article>

          <article className="board small-board report">
            <h3>Reports without exporting</h3>
            <p>
              Sales, customers and abandoned checkouts in one place, filterable down to a single
              product.
            </p>
            <ReportChalk />
          </article>

          <article className="keyring">
            <h3>Roles and keys</h3>
            <p>
              Give staff exactly the access they need. Issue API keys that can be revoked in one
              click.
            </p>
            <RoleKeys />
          </article>
        </div>

        <ul className="string" aria-label="At a glance">
          <Ticket value="14" label="days free to try" tilt="-3deg" />
          <Ticket value="0" label="credit cards needed" tilt="2deg" />
          <Ticket value="5" label="trade-specific themes" tilt="-1.5deg" />
          <Ticket value="100%" label="of template code is editable" tilt="2.5deg" />
        </ul>
      </div>
    </section>
  );
}
