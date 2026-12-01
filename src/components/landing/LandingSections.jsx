import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ONBOARDING_PATH } from "@/lib/auth";
import { reducedMotion, useScrollProgress } from "./hooks";
import Icon from "./Icon";
import ProductArt, { hasArt } from "./ProductArt";

/* ---------------- Trade explorer ---------------- */
const TRADES = [
  {
    name: "Beauty",
    announce: "Free shipping on orders over $50",
    badges: ["Bestseller", "New", "Save 15%"],
    cta: "Shop now",
    note: "Shade finders, subscriptions",
    icon: "sparkles",
    tone: "#F1E4D3",
    title: "Find the shade, keep the customer.",
    sub: "Shade finders and refill subscriptions built into the product page.",
    items: [
      ["droplet", "Glow serum", "$38"],
      ["lips", "Velvet tint", "$22"],
      ["mirror", "Skin kit", "$64"],
    ],
    tags: ["Shade finder", "Subscriptions", "Reviews"],
  },
  {
    name: "Fashion",
    announce: "New season drop: free returns for 30 days",
    badges: ["New", "Low stock", "Bestseller"],
    cta: "Shop now",
    note: "Size grids, drops, lookbooks",
    icon: "shirt",
    tone: "#F5F0E6",
    title: "Drops that sell out on schedule.",
    sub: "Size grids, scheduled drops and lookbooks that feel like a magazine.",
    items: [
      ["coat", "Wool coat", "$180"],
      ["shoe", "Court low", "$96"],
      ["handbag", "Day bag", "$120"],
    ],
    tags: ["Size grid", "Scheduled drops", "Lookbook"],
  },
  {
    name: "Electronics",
    announce: "Bundle and save up to 20% this week",
    badges: ["Bestseller", "New", "Bundle"],
    cta: "Shop now",
    note: "Spec tables, bundles",
    icon: "headphones",
    tone: "#E7E9EE",
    title: "Specs first, questions later.",
    sub: "Spec tables, compare views and bundles that raise the basket.",
    items: [
      ["headphones", "Studio cans", "$249"],
      ["watch", "Pulse watch", "$199"],
      ["battery", "Power brick", "$59"],
    ],
    tags: ["Spec tables", "Bundles", "Compare"],
  },
  {
    name: "Manufacturing",
    announce: "Net-30 terms available for approved accounts",
    badges: ["Bulk", "Bulk", "Custom"],
    cta: "Request a quote",
    note: "Wholesale tiers, quotes",
    icon: "factory",
    tone: "#EDE6D8",
    title: "Wholesale without the back-and-forth.",
    sub: "Tiered pricing, minimum quantities and quote requests in one flow.",
    items: [
      ["gear", "Bearing set", "from $4"],
      ["bolt", "Fastener box", "from $12"],
      ["wrench", "Tool crate", "Quote"],
    ],
    tags: ["Price tiers", "Quotes", "Min. quantities"],
  },
  {
    name: "Grocery",
    announce: "Order by 2pm for same-day delivery",
    badges: ["Organic", "Fresh", "Local"],
    cta: "Book a delivery slot",
    note: "Weight pricing, delivery slots",
    icon: "basket",
    tone: "#F3EDDC",
    title: "Fresh by the gram, on time.",
    sub: "Weight-based pricing and delivery slots your customers can pick.",
    items: [
      ["basket", "Avocados", "$6/kg"],
      ["bread", "Sourdough", "$7"],
      ["cheese", "Aged cheddar", "$18/kg"],
    ],
    tags: ["Weight pricing", "Delivery slots", "Substitutions"],
  },
];

/* Extra storefront detail per demo product: category, reviews, compare-at price, swatches, tile tint */
const DETAIL = {
  "Glow serum": {
    cat: "Serum",
    reviews: 214,
    was: "$46",
    swatches: ["#E8CDB8", "#D9A58B", "#B97A5E"],
    tint: "#EFD9CB",
  },
  "Velvet tint": {
    cat: "Lip",
    reviews: 98,
    swatches: ["#C0504D", "#9C3B3B", "#D98880", "#6E2B2B"],
    tint: "#EBCFCB",
  },
  "Skin kit": { cat: "Sets", reviews: 61, was: "$78", swatches: [], tint: "#DCE3DA" },
  "Wool coat": {
    cat: "Outerwear",
    reviews: 142,
    swatches: ["#2B2F3A", "#B8A58A", "#7B5E45"],
    tint: "#E3DCD0",
  },
  "Court low": {
    cat: "Footwear",
    reviews: 87,
    swatches: ["#FFFFFF", "#1F2937", "#B8A58A"],
    tint: "#DDE1E6",
  },
  "Day bag": {
    cat: "Accessories",
    reviews: 53,
    was: "$150",
    swatches: ["#7B5E45", "#1F2937"],
    tint: "#EADFCF",
  },
  "Studio cans": {
    cat: "Audio",
    reviews: 536,
    swatches: ["#1F2937", "#E5E7EB", "#B8A58A"],
    tint: "#DCE0E8",
  },
  "Pulse watch": {
    cat: "Wearables",
    reviews: 318,
    was: "$229",
    swatches: ["#1F2937", "#C9B28A"],
    tint: "#E2E4DD",
  },
  "Power brick": { cat: "Charging", reviews: 129, swatches: [], tint: "#E6E1D8" },
  "Bearing set": {
    cat: "Bearings",
    reviews: 44,
    swatches: [],
    tint: "#DDE0E3",
    note: "Min. order 50",
  },
  "Fastener box": {
    cat: "Fasteners",
    reviews: 71,
    swatches: [],
    tint: "#E5E0D3",
    note: "Min. order 10",
  },
  "Tool crate": { cat: "Tools", reviews: 19, swatches: [], tint: "#E0DDD8", note: "Custom quote" },
  Avocados: { cat: "Produce", reviews: 302, swatches: [], tint: "#DCE5D2", note: "Per kg" },
  Sourdough: { cat: "Bakery", reviews: 188, swatches: [], tint: "#EBDDC6", note: "Baked today" },
  "Aged cheddar": {
    cat: "Dairy",
    reviews: 96,
    was: "$21/kg",
    swatches: [],
    tint: "#EFE2BF",
    note: "Per kg",
  },
};
const CATS = {
  Beauty: ["Serums", "Lips", "Sets"],
  Fashion: ["Outerwear", "Footwear", "Bags"],
  Electronics: ["Audio", "Wearables", "Charging"],
  Manufacturing: ["Bearings", "Fasteners", "Tools"],
  Grocery: ["Produce", "Bakery", "Dairy"],
};

/* Each trade's stall gets its own awning, every pair drawn from the stall palette */
const AWNINGS = {
  Beauty: ["var(--marigold)", "var(--canvas-stripe)"],
  Fashion: ["var(--slate)", "var(--canvas-stripe)"],
  Electronics: ["var(--awning)", "var(--canvas-stripe)"],
  Manufacturing: ["var(--pine)", "var(--canvas-stripe)"],
  Grocery: ["var(--awning)", "var(--marigold)"],
};

export function TradeExplorer() {
  const [idx, setIdx] = useState(0);
  const [auto, setAuto] = useState(true);
  const t = TRADES[idx];

  useEffect(() => {
    if (!auto || reducedMotion()) return undefined;
    const id = setTimeout(() => setIdx((i) => (i + 1) % TRADES.length), 5000);
    return () => clearTimeout(id);
  }, [idx, auto]);

  return (
    <section className="lp-trades-section" id="features">
      <div className="wrap">
        <div className="lp-head split">
          <h2 className="display">
            Built for the shop you <mark>actually</mark> run.
          </h2>
          <p>
            Start from a theme made for your trade, then change anything: sections, fields, even the
            template code. Pick one to preview it.
          </p>
        </div>

        <div className="lp-explorer">
          <div className="trade-col">
          <div className="lp-trades" role="tablist" aria-label="Trade themes">
            {TRADES.map((x, i) => (
              <button
                key={x.name}
                role="tab"
                aria-selected={i === idx}
                className={`lp-trade ${i === idx ? "on" : ""}`}
                style={{ "--tone": x.tone }}
                onClick={() => {
                  setIdx(i);
                  setAuto(false);
                }}
              >
                <span className="ico">
                  <Icon name={x.icon} size={20} />
                </span>
                <span>
                  <b>{x.name}</b>
                  <small>{x.note}</small>
                </span>
                {i === idx && auto && <span className="progress" key={`p-${idx}`} />}
              </button>
            ))}
          </div>
          <Link to={`${ONBOARDING_PATH}?step=themes`} className="ink-link more">
            Browse all themes <Icon name="arrow" size={16} stroke={2} className="arrow" />
          </Link>
          </div>

          <div
            className="lp-stall"
            style={{ "--a1": AWNINGS[t.name][0], "--a2": AWNINGS[t.name][1] }}
          >
            <div className="stall-awning" aria-hidden="true">
              <span className="sign" key={t.name}>
                {t.name} Co.
              </span>
            </div>
          <div className="lp-browser">
            <div className="chrome">
              <i />
              <i />
              <i />
              <span className="nav-btns">
                <Icon name="back" size={14} stroke={2} />
                <Icon name="forward" size={14} stroke={2} />
              </span>
              <span className="url">
                <Icon name="lock" size={11} stroke={2} />
                {t.name.toLowerCase()}-store.example.com
              </span>
            </div>
            <div className="lp-shop" style={{ "--tone": t.tone }}>
              <div className="announce">{t.announce}</div>
              <div className="inner" key={t.name}>
                <div className="nav">
                  <b>{t.name} Co.</b>
                  <span className="links">
                    <i>Shop</i>
                    <i>Collections</i>
                    <i>Journal</i>
                  </span>
                  <span className="tools">
                    <Icon name="search" size={16} />
                    <Icon name="heart" size={16} />
                    <span className="bag">
                      <Icon name="bag" size={16} />
                      <em>2</em>
                    </span>
                  </span>
                </div>
                <div className="hero">
                  <div>
                    <h3 className="theme-serif">{t.title}</h3>
                    <p className="sub">{t.sub}</p>
                    <div className="actions">
                      <span className="pri">{t.cta}</span>
                      <span className="sec">View lookbook</span>
                    </div>
                  </div>
                  <ul className="tags">
                    {t.tags.map((x) => (
                      <li key={x}>
                        <Icon name="shield" size={14} stroke={2} />
                        {x}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="toolbar">
                  <span className="cats">
                    <em className="on">All</em>
                    {CATS[t.name].map((c) => (
                      <em key={c}>{c}</em>
                    ))}
                  </span>
                  <span className="sort">
                    <Icon name="sliders" size={13} /> Filter
                    <span className="sep" />
                    Sort: Featured <Icon name="chevron" size={13} stroke={2} />
                  </span>
                </div>
                <div className="cards">
                  {t.items.map(([icon, name, price], n) => {
                    const d = DETAIL[name] || {};
                    return (
                      <div className="card" key={name}>
                        <div className={`img v${n}`} style={{ "--tint": d.tint }}>
                          <span className="badge">{t.badges[n]}</span>
                          <span className="wish">
                            <Icon name="heart" size={14} />
                          </span>
                          {hasArt(name) ? (
                            <ProductArt name={name} className="art" />
                          ) : (
                            <span className="plate">
                              <Icon name={icon} size={46} stroke={1.15} />
                            </span>
                          )}
                          {price !== "Quote" && <span className="quick">Quick add</span>}
                        </div>
                        <div className="meta">
                          <small className="cat">{d.cat}</small>
                          <p>{name}</p>
                          <span className="stars" aria-label="4.8 out of 5">
                            {[0, 1, 2, 3, 4].map((k) => (
                              <Icon key={k} name="star" size={11} stroke={1.5} />
                            ))}
                            <small>4.8 ({d.reviews})</small>
                          </span>
                          {d.swatches?.length > 0 && (
                            <span className="swatches">
                              {d.swatches.map((c, k) => (
                                <i
                                  key={c}
                                  className={k === 0 ? "on" : ""}
                                  style={{ background: c }}
                                />
                              ))}
                            </span>
                          )}
                          {d.note && <small className="note">{d.note}</small>}
                          <div className="buy">
                            <strong>
                              {price}
                              {d.was && <s>{d.was}</s>}
                            </strong>
                            <span>{price === "Quote" ? "Request" : "Add"}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="trust">
                  <span>
                    <Icon name="truck" size={16} /> Fast, tracked delivery
                  </span>
                  <span>
                    <Icon name="returns" size={16} /> 30-day returns
                  </span>
                  <span>
                    <Icon name="shield" size={16} /> Secure checkout
                  </span>
                </div>
              </div>
              <div className="toast" key={`toast-${t.name}`} role="status">
                <span className="ok">
                  <Icon name="check" size={14} stroke={2.5} />
                </span>
                <span>
                  <b>{t.items[0][1]} added</b>
                  <small>2 items · View cart</small>
                </span>
              </div>
            </div>
          </div>
          </div>
        </div>

      </div>
    </section>
  );
}

/* ---------------- Steps ---------------- */
const STEPS = [
  [
    "Pick a theme",
    "Choose one built for your trade. It already has the fields and sections you need.",
  ],
  [
    "Make it yours",
    "Change sections and fields in the editor, or open the template code. Preview as you go.",
  ],
  [
    "Open the doors",
    "Connect payments and your domain, import your products, and start selling.",
  ],
];

/* Tally marks: one stroke per step number, drawn in chalk */
function Tally({ n }) {
  return (
    <svg className="tally-mark" viewBox="0 0 44 40" aria-hidden="true">
      {Array.from({ length: n }, (_, k) => (
        <path key={k} d={`M${8 + k * 12} 6 L${6 + k * 12} 34`} style={{ "--k": k }} />
      ))}
    </svg>
  );
}

/* Matches the CSS breakpoint where the steps board is pinned (sticky). */
const PIN_QUERY = "(min-width: 900px) and (min-height: 640px)";

export function Steps() {
  const [step, setStep] = useState(0);
  const listRef = useRef(null);
  const ref = useScrollProgress({
    mode: "sticky",
    onStep: (p) => {
      // Only the pinned board is chalked by section progress; unpinned layouts use the rows below.
      if (!reducedMotion() && !window.matchMedia?.(PIN_QUERY).matches) return;
      const next = p >= 0.999 ? 3 : Math.min(3, Math.floor(p * 3.2 + 0.35));
      setStep((s) => (s === next ? s : next));
    },
  });

  // Unpinned (phones, short windows): chalk each step as its row rises past the lower third.
  useEffect(() => {
    if (reducedMotion()) return undefined;
    const mq = window.matchMedia?.(PIN_QUERY);
    let raf = 0;
    const measure = () => {
      raf = 0;
      if (!mq || mq.matches || !listRef.current) return;
      const line = window.innerHeight * 0.72;
      const rows = [...listRef.current.children];
      const next = rows.filter((li) => li.getBoundingClientRect().top < line).length;
      setStep((s) => (s === next ? s : next));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <section
      className="lp-steps"
      ref={ref}
      aria-label="How it works"
      style={{ "--step": step / STEPS.length }}
    >
      <div className="pin">
        <div className="wrap">
          <div className="board steps-board">
            <div className="steps-head">
              <h2 className="display chalk">From idea to open for business in three steps.</h2>
              <div className="meter" aria-hidden="true">
                <i />
              </div>
            </div>
            <ol className="steps" ref={listRef}>
              {STEPS.map(([h, p], i) => (
                <li
                  key={h}
                  className={`${i < step ? "chalked" : ""} ${i === step - 1 ? "current" : ""}`}
                >
                  <Tally n={i + 1} />
                  <div>
                    <h3>{h}</h3>
                    <p>{p}</p>
                  </div>
                  <span className="tick" aria-hidden="true">
                    <svg viewBox="0 0 24 24">
                      <path d="M4 13l5 5L20 6" />
                    </svg>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------- FAQ ---------------- */
const FAQS = [
  [
    "Do I need a credit card to start?",
    "No. You can start building your store without entering your credit card details.",
  ],
  [
    "Can I use my own domain name?",
    "Yes. You can connect your existing domain name to your online store.",
  ],
  [
    "How do I get paid?",
    "You can connect supported payment providers to accept payments from your customers.",
  ],
  [
    "Can I move my products from another platform?",
    "Yes. You can migrate your existing product information and store data to Store.",
  ],
  [
    "Can I cancel anytime?",
    "Yes. You can cancel your plan whenever you want according to the terms of your selected plan.",
  ],
];

export function Faq() {
  const [open, setOpen] = useState(0);
  return (
    <section className="lp-faq" id="resources">
      <div className="wrap faq-grid">
        <div className="faq-head">
          <h2 className="display">Questions, answered.</h2>
          <p>Still unsure? Our help center is a message away.</p>
          <Link to="/contact" className="ink-link">
            Contact us <Icon name="arrow" size={16} stroke={2} className="arrow" />
          </Link>
        </div>
        <div className="board faq-list">
          {FAQS.map(([q, a], i) => {
            const isOpen = open === i;
            return (
              <div key={q} className={`item ${isOpen ? "open" : ""}`}>
                <button
                  type="button"
                  className="q"
                  aria-expanded={isOpen}
                  aria-controls={`lp-faq-${i}`}
                  onClick={() => setOpen(isOpen ? null : i)}
                >
                  <span>{q}</span>
                  <span className="rule" aria-hidden="true" />
                  <span className="price" aria-hidden="true">
                    {isOpen ? "Close" : "Answer"}
                  </span>
                </button>
                <div className="a" id={`lp-faq-${i}`} role="region">
                  <div>
                    <p>{a}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
