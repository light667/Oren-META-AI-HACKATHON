"use client";

import { useEffect, useRef, useState } from "react";
import { LogoMark } from "@/components/logo";
import { sceneOpacity } from "./robot-math";
import type { OrenScene } from "./oren-robot-scene";

type NetworkInformation = { saveData?: boolean };

/**
 * Oren en 3D, fixé derrière toute la vitrine. three.js n'est téléchargé
 * qu'après l'affichage de la page ; en attendant (ou si l'appareil ne
 * peut pas, ou en mode économie de données) on montre la tête d'Oren en
 * image vectorielle.
 */
export function OrenRobot() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const layer = layerRef.current;
    if (!canvas || !layer) return;

    const connection = (navigator as Navigator & { connection?: NetworkInformation }).connection;
    if (connection?.saveData) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let scene: OrenScene | null = null;
    let cancelled = false;

    const onScroll = () => {
      const progress = window.scrollY / Math.max(window.innerHeight, 1);
      scene?.setScroll(progress);
      layer.style.opacity = String(sceneOpacity(progress));
    };
    const onPointer = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      scene?.setPointer((event.clientX / window.innerWidth) * 2 - 1, (event.clientY / window.innerHeight) * 2 - 1);
    };

    import("./oren-robot-scene")
      .then(({ createOrenScene }) => {
        if (cancelled) return;
        scene = createOrenScene(canvas, { reducedMotion });
        onScroll();
        setReady(true);
      })
      .catch(() => {
        // WebGL indisponible : la tête vectorielle reste affichée.
      });

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointermove", onPointer, { passive: true });
    return () => {
      cancelled = true;
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onPointer);
      scene?.dispose();
    };
  }, []);

  return (
    <div ref={layerRef} className="ln-robot" aria-hidden>
      <canvas ref={canvasRef} className={ready ? "ln-robot-canvas is-ready" : "ln-robot-canvas"} />
      <div className={ready ? "ln-robot-fallback is-hidden" : "ln-robot-fallback"}>
        <LogoMark colored className="h-full w-full" />
      </div>
    </div>
  );
}
