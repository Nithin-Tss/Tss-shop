import { useEffect, useRef, useState } from "react";

const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** True once the element has scrolled into view (stays true). */
export function useInView(options = { threshold: 0.2 }) {
  const ref = useRef(null);
  // Without IntersectionObserver support, treat the element as already seen.
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === "undefined");
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return undefined;
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setSeen(true);
        io.disconnect();
      }
    }, options);
    io.observe(el);
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seen]);
  return [ref, seen];
}

/** Animates a number from 0 to `to` once `start` is true. */
export function useCountUp(to, start, duration = 1600) {
  const [value, setValue] = useState(0);
  const reduced = reducedMotion();
  useEffect(() => {
    if (!start || reduced) return undefined;
    let raf;
    const t0 = performance.now();
    const tick = (now) => {
      const p = Math.min((now - t0) / duration, 1);
      setValue(to * (1 - Math.pow(1 - p, 4)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, start, duration, reduced]);
  return start && reduced ? to : value;
}

/** Wraps children with a fade-up reveal on scroll. */
export function Reveal({ as: Tag = "div", delay = 0, className = "", children, ...rest }) {
  const [ref, seen] = useInView({ threshold: 0.15 });
  return (
    <Tag
      ref={ref}
      className={`reveal ${seen ? "in" : ""} ${className}`}
      style={{ "--d": `${delay}ms` }}
      {...rest}
    >
      {children}
    </Tag>
  );
}

/** Cursor-follow spotlight: sets --mx / --my on the element. */
export function spotlight(e) {
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
  e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
}

export { reducedMotion };

/**
 * Scroll progress of an element through the viewport, written to the element as the CSS
 * variable --p (0 to 1) every frame without re-rendering. `mode: "sticky"` measures how far a
 * tall section has scrolled past the top (for pinned content); `mode: "enter"` measures the
 * element rising from the bottom of the viewport to the top. `onStep` receives the progress
 * so callers can keep a coarse value (such as the active step) in state.
 */
export function useScrollProgress({ mode = "enter", onStep } = {}) {
  const ref = useRef(null);
  const stepRef = useRef(onStep);
  useEffect(() => {
    stepRef.current = onStep;
  });
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (reducedMotion()) {
      el.style.setProperty("--p", "1");
      stepRef.current?.(1);
      return undefined;
    }
    let raf = 0;
    const measure = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight || 1;
      const p =
        mode === "sticky"
          ? -r.top / Math.max(1, r.height - vh)
          : (vh - r.top) / Math.max(1, vh * 0.9);
      const clamped = Math.min(1, Math.max(0, p));
      el.style.setProperty("--p", clamped.toFixed(4));
      stepRef.current?.(clamped);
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
  }, [mode]);
  return ref;
}
