import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ONBOARDING_PATH, STORES_PATH, useSession } from "@/lib/auth";
import { reducedMotion } from "./hooks";
import Icon from "./Icon";

/* Sample day at a demo stall: what is on the board when the page loads */
const OPENING = { total: 1284, count: 23 };

const PEOPLE = [
  ["Amara Okafor", "#4821", 184, "Paid"],
  ["Lucas Meyer", "#4820", 62.5, "Packed"],
  ["Hana Sato", "#4819", 329, "Paid"],
  ["Diego Ruiz", "#4818", 48, "Shipped"],
  ["Priya Nair", "#4817", 126, "Paid"],
  ["Tom Becker", "#4816", 91.2, "Shipped"],
  ["Sofia Rossi", "#4815", 215, "Packed"],
  ["Noah Kim", "#4814", 74, "Paid"],
];

const PERKS = [
  ["Visual editor", "Change anything by clicking it"],
  ["Payments built in", "Accept cards from day one"],
  ["Orders and stock", "Tracked in one dashboard"],
];

const money = (n, cents = true) =>
  n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: cents ? 2 : 0,
    maximumFractionDigits: cents ? 2 : 0,
  });

/* Orders counted the way a stall keeps count: gates of five chalk strokes */
function TallyMarks({ n }) {
  const gates = Math.floor(n / 5);
  const rest = n % 5;
  const groups = [...Array(gates).fill(5), ...(rest ? [rest] : [])];
  return (
    <svg className="marks" viewBox={`0 0 ${groups.length * 38} 34`} aria-hidden="true">
      {groups.map((size, g) => (
        <g key={g} transform={`translate(${g * 38} 0)`}>
          {Array.from({ length: Math.min(size, 4) }, (_, k) => (
            <path key={k} d={`M${4 + k * 7} 4 L${3 + k * 7} 30`} />
          ))}
          {size === 5 && <path className="gate" d="M0 24 L30 8" />}
        </g>
      ))}
    </svg>
  );
}

export default function LandingHero() {
  const signedIn = Boolean(useSession()?.token);
  const [feed, setFeed] = useState([0, 1, 2, 3, 4, 5]);
  const [day, setDay] = useState(OPENING);
  const tick = useRef(6);

  // A new order is chalked onto the board every few seconds, and the day's tally moves with it
  useEffect(() => {
    if (reducedMotion()) return undefined;
    const id = setInterval(() => {
      const idx = tick.current++ % PEOPLE.length;
      setFeed((f) => [idx, ...f.slice(0, 5)]);
      setDay((d) => ({ total: d.total + PEOPLE[idx][2], count: d.count + 1 }));
    }, 3800);
    return () => clearInterval(id);
  }, []);

  return (
    <section className="lp-hero" id="top">
      <div className="wrap stall">
        <div className="board main-board">
          <h1 className="display chalk">
            Build your store, <span className="underlined">without writing code.</span>
            <svg className="stroke" viewBox="0 0 400 24" preserveAspectRatio="none" aria-hidden="true">
              <path d="M4 16 C 90 6, 190 20, 280 10 S 380 8, 396 13" />
            </svg>
          </h1>
          <p className="lede">
            Choose a design, add your products and start taking orders. Payments, inventory and
            shipping are already set up for you.
          </p>
          <div className="cta">
            <Link to={signedIn ? STORES_PATH : ONBOARDING_PATH} className="ticket">
              {signedIn ? "Open your stores" : "Start free"}
              <Icon name="arrow" size={18} stroke={2.2} className="arrow" />
            </Link>
            <a href="#features" className="chalk-link">
              See how it works
            </a>
          </div>
          <p className="fine">Free for 14 days. No credit card required.</p>
        </div>

        <ul className="tags" aria-label="Included with every store">
          {PERKS.map(([title, text], i) => (
            <li key={title} style={{ "--r": `${[-3, 2.5, -1.5][i]}deg` }}>
              <span className="tag">
                <b>{title}</b>
                <span>{text}</span>
              </span>
            </li>
          ))}
        </ul>

        <div className="tally-wrap">
          <div className="board tally" aria-label="Sample sales tally from a demo store">
            <div className="top">
              <span className="title">
                <i className="live" aria-hidden="true" />
                Today&apos;s tally
              </span>
            </div>

            <div className="figure">
              <span className="big" data-numeric>
                {money(day.total, false)}
              </span>
              <span className="count">
                <TallyMarks n={Math.min(day.count, 35)} />
                <span data-numeric>{day.count} orders on a sample day</span>
              </span>
            </div>

            <ol className="orders" aria-live="polite">
              {feed.map((idx, i) => {
                const [name, id, amt, status] = PEOPLE[idx];
                return (
                  <li className={i === 0 ? "new" : ""} key={`${id}-${i === 0 ? "new" : i}`}>
                    <span className="who">
                      {name}
                      <small>{id}</small>
                    </span>
                    <span className={`status ${status}`}>{status}</span>
                    <span className="amt" data-numeric>
                      {money(amt)}
                    </span>
                  </li>
                );
              })}
            </ol>
            <p className="sample-note">Sample orders from a demo store</p>
          </div>
        </div>
      </div>
    </section>
  );
}
