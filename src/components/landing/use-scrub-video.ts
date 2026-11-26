"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Vidéo pilotée par le défilement (option : NEXT_PUBLIC_LANDING_VIDEO_URL).
 *
 * - La vidéo doit être encodée « tout en images clés » (all-intra) : chaque
 *   image est une image clé, donc un saut vers n'importe quel instant est
 *   immédiat. Commande dans docs/VITRINE_DEFILEMENT.md.
 * - Elle est d'abord téléchargée en entier (blob) : chercher une image dans
 *   un blob local est quasi instantané, alors que des requêtes partielles
 *   sur le réseau donnent un diaporama saccadé.
 * - Si le téléchargement échoue ou traîne (15 s), on lit directement l'URL.
 */
export function useScrubVideo(url: string | undefined) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [loaded, setLoaded] = useState(0);
  const [ready, setReady] = useState(false);
  // Dernière position demandée : rejouée quand un saut en cours se termine.
  const wantedRef = useRef(0);

  useEffect(() => {
    const clip = videoRef.current;
    if (!url || !clip) return;

    let attached = false;
    let objectUrl = "";
    const timers: number[] = [];
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;

    const start = () => setReady(true);
    const catchUp = () => seekClip(clip, wantedRef.current);
    clip.addEventListener("seeked", catchUp);

    const attach = (src: string) => {
      if (attached) return;
      attached = true;
      clip.addEventListener("loadedmetadata", () => clip.pause(), { once: true });
      clip.addEventListener("loadeddata", start, { once: true });
      clip.addEventListener("canplaythrough", start, { once: true });
      clip.addEventListener("error", start, { once: true });
      clip.src = src;
      clip.load();
      // Un décodage bloqué ne doit jamais laisser la page derrière l'écran de chargement.
      timers.push(window.setTimeout(start, 12000));
    };

    timers.push(
      window.setTimeout(() => {
        if (attached) return;
        controller?.abort();
        setLoaded(1);
        attach(url);
      }, 15000),
    );

    fetch(url, { signal: controller?.signal })
      .then(async (res) => {
        if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
        const total = Number(res.headers.get("content-length")) || 0;
        const reader = res.body.getReader();
        const chunks: BlobPart[] = [];
        let got = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
          got += value.length;
          // Sans taille annoncée : estimation (environ 11 Mo), plafonnée à 95 %.
          setLoaded(total ? got / total : Math.min(got / 11e6, 0.95));
        }
        return new Blob(chunks, { type: "video/mp4" });
      })
      .then((blob) => {
        setLoaded(1);
        objectUrl = URL.createObjectURL(blob);
        attach(objectUrl);
      })
      .catch(() => {
        // CORS, coupure réseau ou abandon : lecture directe.
        setLoaded(1);
        attach(url);
      });

    // iOS n'affiche aucune image d'une vidéo jamais lancée : on la lance
    // puis la met en pause une fois, au premier geste.
    const unlock = () => {
      const played = clip.play();
      if (played && typeof played.then === "function") {
        played.then(() => clip.pause()).catch(() => {});
      } else {
        clip.pause();
      }
    };
    const events = ["touchstart", "pointerdown", "wheel", "keydown"] as const;
    events.forEach((name) => window.addEventListener(name, unlock, { once: true, passive: true }));

    return () => {
      controller?.abort();
      timers.forEach((id) => window.clearTimeout(id));
      events.forEach((name) => window.removeEventListener(name, unlock));
      clip.removeEventListener("seeked", catchUp);
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url]);

  /** Place la vidéo à la progression 0..1 (ignoré tant qu'elle n'est pas prête). */
  const seek = useCallback((progress: number) => {
    wantedRef.current = progress;
    if (videoRef.current) seekClip(videoRef.current, progress);
  }, []);

  return { videoRef, loaded, ready, seek };
}

function seekClip(clip: HTMLVideoElement, progress: number) {
  if (!clip.duration || clip.readyState < 2 || clip.seeking) return;
  const time = progress * clip.duration;
  // Moins d'une demi-image d'écart (24 i/s) : rien à faire.
  if (Math.abs(clip.currentTime - time) < 0.02) return;
  try {
    clip.currentTime = time;
  } catch {
    // position refusée par le navigateur : le prochain « seeked » réessaie
  }
}
