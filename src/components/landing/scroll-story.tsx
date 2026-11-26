"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { useI18n } from "@/i18n/context";
import { OrderScene } from "./order-scene";
import {
  PANEL_CUES,
  PANEL_DRIFT,
  easeToward,
  panelState,
  sectionProgress,
} from "./scroll-math";
import { useScrubVideo } from "./use-scrub-video";
import "./landing.css";

// Vidéo facultative : remplace la scène en code quand elle est définie.
const VIDEO_URL = process.env.NEXT_PUBLIC_LANDING_VIDEO_URL?.trim() || undefined;

export type PanelAction = { href: string; label: string };

/**
 * Haut de la vitrine : une section haute dont l'écran reste collé pendant
 * le défilement. Le défilement fait avancer la scène et fait apparaître
 * trois écrans de texte, l'un après l'autre (un titre, une phrase, un bouton).
 */
export function ScrollStory({ actions }: { actions: PanelAction[] }) {
  const { t } = useI18n();
  const L = t.landing;
  const storyRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const meterRef = useRef<HTMLElement>(null);
  const panelRefs = useRef<(HTMLDivElement | null)[]>([]);
  const { videoRef, loaded, ready, seek } = useScrubVideo(VIDEO_URL);

  useEffect(() => {
    const story = storyRef.current;
    const stage = stageRef.current;
    const meter = meterRef.current;
    if (!story || !stage || !meter) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let target = 0;
    let shown = 0;
    let raf = 0;

    // Petits écrans : le téléphone commence sous le plus long des textes.
    const measure = () => {
      let bottom = 0;
      panelRefs.current.forEach((el) => {
        const last = el?.lastElementChild as HTMLElement | null;
        if (last) bottom = Math.max(bottom, last.offsetTop + last.offsetHeight);
      });
      stage.style.setProperty("--text-bottom", `${Math.round(bottom)}px`);
    };

    const read = () => {
      const rect = story.getBoundingClientRect();
      target = sectionProgress(rect.top, rect.height, window.innerHeight);
    };

    const paint = () => {
      stage.style.setProperty("--p", shown.toFixed(4));
      meter.style.transform = `scaleX(${shown})`;
      meter.style.opacity = target > 0 && target < 1 ? "" : "0";
      panelRefs.current.forEach((el, i) => {
        if (!el) return;
        const state = panelState(shown, PANEL_CUES[i], reduceMotion ? 0 : PANEL_DRIFT);
        el.style.opacity = String(state.opacity);
        el.style.transform = `translate3d(0, ${state.y.toFixed(2)}px, 0)`;
        el.style.pointerEvents = state.opacity > 0.6 ? "auto" : "none";
      });
      seek(shown);
    };

    // La boucle ne tourne que pendant le rattrapage, puis s'arrête.
    const frame = () => {
      shown = reduceMotion ? target : easeToward(shown, target);
      paint();
      raf = shown === target ? 0 : window.requestAnimationFrame(frame);
    };
    const kick = () => {
      read();
      if (!raf) raf = window.requestAnimationFrame(frame);
    };
    const onResize = () => {
      measure();
      kick();
    };

    measure();
    read();
    shown = target;
    paint();
    window.addEventListener("scroll", kick, { passive: true });
    window.addEventListener("resize", onResize);
    // Les polices chargées après coup changent la hauteur des titres.
    document.fonts?.ready.then(measure).catch(() => {});
    return () => {
      window.removeEventListener("scroll", kick);
      window.removeEventListener("resize", onResize);
      window.cancelAnimationFrame(raf);
    };
  }, [seek]);

  // Au clavier, un bouton d'un écran caché amène la page jusqu'à cet écran.
  function revealPanel(index: number) {
    const story = storyRef.current;
    if (!story) return;
    const cue = PANEL_CUES[index];
    const middle = (cue[1] + Math.min(cue[2], 1)) / 2;
    const travel = story.offsetHeight - window.innerHeight;
    const top = story.getBoundingClientRect().top + window.scrollY + middle * travel;
    if (Math.abs(window.scrollY - top) > 4) window.scrollTo({ top, behavior: "instant" });
  }

  return (
    <section ref={storyRef} className="ln-story" aria-labelledby="ln-title-0">
      <i ref={meterRef} className="ln-meter" aria-hidden />
      <div ref={stageRef} className="ln-stage" style={{ "--p": 0 } as React.CSSProperties}>
        <div className="ln-scene">
          {VIDEO_URL ? (
            <>
              <video
                ref={videoRef}
                className="ln-video"
                muted
                playsInline
                preload="auto"
                disablePictureInPicture
                aria-hidden
              />
              <div className="ln-veil" aria-hidden />
            </>
          ) : (
            <OrderScene />
          )}
        </div>

        <div className="ln-panels">
          {L.panels.map((panel, i) => {
            const Title = i === 0 ? "h1" : "h2";
            const initial = panelState(0, PANEL_CUES[i]);
            const action = actions[i];
            return (
              <div
                key={panel.title}
                ref={(el) => {
                  panelRefs.current[i] = el;
                }}
                className="ln-panel"
                style={{
                  opacity: initial.opacity,
                  transform: `translate3d(0, ${initial.y}px, 0)`,
                  pointerEvents: initial.opacity > 0.6 ? "auto" : "none",
                }}
              >
                <p className="ln-eyebrow">{panel.eyebrow}</p>
                <Title id={`ln-title-${i}`} className="ln-title">
                  {panel.title}
                </Title>
                <p className="ln-sub">{panel.body}</p>
                {action && (
                  <div className="ln-cta">
                    <Link href={action.href} className="ln-pill ln-pill-lg" onFocus={() => revealPanel(i)}>
                      {action.label}
                    </Link>
                  </div>
                )}
                {i === 0 && (
                  <p className="ln-hint" aria-hidden>
                    {L.scrollHint}
                    <ChevronDown className="h-3.5 w-3.5" />
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {VIDEO_URL && (
          <div className={ready ? "ln-boot ln-boot-done" : "ln-boot"} aria-hidden>
            <div className="ln-boot-bar">
              <i style={{ transform: `scaleX(${loaded})` }} />
            </div>
            <p className="ln-num">
              {L.loading} {Math.round(loaded * 100)} %
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
