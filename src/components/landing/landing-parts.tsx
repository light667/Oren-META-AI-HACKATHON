"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

export function usePrefersReducedMotion() {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  );
}

/**
 * Un client écrit à Oren : les messages se tapent lettre par lettre
 * (38 ms), restent 2,6 s, s'effacent, puis le suivant arrive.
 */
export function TypingPrompt({ label, prompts }: { label: string; prompts: readonly string[] }) {
  const reduced = usePrefersReducedMotion();
  const [index, setIndex] = useState(0);
  const [length, setLength] = useState(0);

  useEffect(() => {
    if (reduced) {
      const timer = window.setInterval(() => setIndex((i) => (i + 1) % prompts.length), 4000);
      return () => window.clearInterval(timer);
    }
    let cancelled = false;
    let timer = 0;
    let i = 0;
    let n = 0;
    const later = (fn: () => void, ms: number) => {
      timer = window.setTimeout(() => !cancelled && fn(), ms);
    };
    const type = () => {
      const text = prompts[i];
      if (n < text.length) {
        n += 1;
        setLength(n);
        later(type, 38);
      } else {
        later(erase, 2600);
      }
    };
    const erase = () => {
      if (n > 0) {
        n = Math.max(0, n - 2);
        setLength(n);
        later(erase, 14);
      } else {
        i = (i + 1) % prompts.length;
        setIndex(i);
        later(type, 250);
      }
    };
    later(type, 600);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [prompts, reduced]);

  const text = prompts[index];
  const shown = reduced ? text : text.slice(0, length);
  const next = prompts[(index + 1) % prompts.length];

  return (
    <div className="ln-prompt">
      <p className="ln-small">{label}</p>
      <div className="ln-prompt-box">
        <p aria-live="off">
          {shown}
          <span className="ln-caret" aria-hidden />
        </p>
      </div>
      <p className="ln-prompt-next" aria-hidden>
        {next}
      </p>
    </div>
  );
}

/** Ce que fait Oren : une action à la fois, la bande avance toutes les 2,4 s. */
export function ActionsStrip({ steps }: { steps: readonly string[] }) {
  const reduced = usePrefersReducedMotion();
  const [active, setActive] = useState(0);
  const [animate, setAnimate] = useState(true);
  // La première action est répétée à la fin : la boucle repart sans saut visible.
  const items = [...steps, steps[0]];

  useEffect(() => {
    const timer = window.setInterval(() => {
      setAnimate(true);
      setActive((i) => i + 1);
    }, 2400);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (active < steps.length) return;
    const timer = window.setTimeout(
      () => {
        setAnimate(false);
        setActive(0);
      },
      reduced ? 0 : 900,
    );
    return () => window.clearTimeout(timer);
  }, [active, steps.length, reduced]);

  return (
    <div className="ln-strip">
      <ol
        className="ln-strip-track"
        style={{
          transform: `translateX(calc(${-active} * var(--tab)))`,
          transition: animate && !reduced ? undefined : "none",
        }}
      >
        {items.map((step, i) => (
          <li
            key={`${step}-${i}`}
            className={i === active ? "is-active" : i < active ? "is-past" : undefined}
            aria-hidden={i === steps.length || undefined}
          >
            <span className="ln-strip-num">{String((i % steps.length) + 1).padStart(2, "0")}</span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Les promesses d'Oren, une à la fois, avec deux flèches. */
export function Promises({
  items,
  signature,
  previousLabel,
  nextLabel,
}: {
  items: readonly string[];
  signature: string;
  previousLabel: string;
  nextLabel: string;
}) {
  const [index, setIndex] = useState(0);
  const [leaving, setLeaving] = useState(false);

  function go(delta: number) {
    if (leaving) return;
    setLeaving(true);
    window.setTimeout(() => {
      setIndex((i) => (i + delta + items.length) % items.length);
      setLeaving(false);
    }, 450);
  }

  const ghost = items[(index + 1) % items.length];

  return (
    <>
      <div className="ln-promise-head">
        <span className="ln-small ln-num">
          {String(index + 1).padStart(2, "0")} / {String(items.length).padStart(2, "0")}
        </span>
      </div>
      <figure className={leaving ? "ln-promise is-leaving" : "ln-promise"}>
        <blockquote>{items[index]}</blockquote>
        <figcaption className="ln-small">{signature}</figcaption>
      </figure>
      <p className="ln-promise-ghost" aria-hidden>
        {ghost}
      </p>
      <div className="ln-arrows">
        <button type="button" onClick={() => go(-1)} aria-label={previousLabel}>
          <ArrowLeft className="h-4 w-4" aria-hidden />
        </button>
        <button type="button" onClick={() => go(1)} aria-label={nextLabel}>
          <ArrowRight className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </>
  );
}
