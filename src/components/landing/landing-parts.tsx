"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";

/**
 * Les promesses d'Oren, une à la fois. La promesse est le titre de l'écran ;
 * la signature et les flèches restent petites.
 */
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

  return (
    <figure className={leaving ? "ln-promise is-leaving" : "ln-promise"}>
      <blockquote className="ln-title ln-title-md">{items[index]}</blockquote>
      <figcaption className="ln-promise-foot">
        <span className="ln-small">{signature}</span>
        <span className="ln-arrows">
          <button type="button" onClick={() => go(-1)} aria-label={previousLabel}>
            <ArrowLeft className="h-4 w-4" aria-hidden />
          </button>
          <button type="button" onClick={() => go(1)} aria-label={nextLabel}>
            <ArrowRight className="h-4 w-4" aria-hidden />
          </button>
        </span>
      </figcaption>
    </figure>
  );
}
