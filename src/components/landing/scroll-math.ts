/**
 * Calculs purs du défilement de la vitrine (testés dans tests/landing).
 *
 * Le défilement ne déplace pas la page : il fait avancer une scène fixe
 * (progression 0..1) pendant que les écrans de texte apparaissent puis
 * disparaissent par-dessus.
 */

/** [début d'apparition, fin d'apparition, début de disparition, fin de disparition] */
export type Cue = readonly [number, number, number, number];

/**
 * Une tranche de défilement par écran. Les trous entre la fin d'un écran
 * et le début du suivant sont voulus : seule la scène bouge, jamais deux
 * textes lisibles en même temps.
 */
export const PANEL_CUES: readonly Cue[] = [
  [0.0, 0.0, 0.15, 0.23],
  [0.35, 0.43, 0.57, 0.65],
  [0.77, 0.85, 1.1, 1.2],
];

/** Course verticale (px) d'un écran quand il entre ou sort. */
export const PANEL_DRIFT = 22;

/** Part de l'écart rattrapée à chaque image : transforme les à-coups en glissé. */
export const EASING_FACTOR = 0.115;

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

/** Courbe douce (smoothstep) sur 0..1. */
export function smooth(t: number) {
  return t * t * (3 - 2 * t);
}

/** 0 avant `a`, 1 après `b`, transition douce entre les deux. */
export function ramp(progress: number, a: number, b: number) {
  if (b <= a) return progress >= b ? 1 : 0;
  return smooth(clamp((progress - a) / (b - a), 0, 1));
}

/** Opacité et décalage d'un écran pour une progression donnée. */
export function panelState(progress: number, cue: Cue, drift = PANEL_DRIFT) {
  const enter = ramp(progress, cue[0], cue[1]);
  const leave = ramp(progress, cue[2], cue[3]);
  return {
    opacity: enter * (1 - leave),
    y: (1 - enter) * drift - leave * drift,
  };
}

/**
 * Progression 0..1 d'une section haute qui défile sous un écran collant :
 * 0 quand son haut touche le haut de la fenêtre, 1 quand son bas touche
 * le bas de la fenêtre.
 */
export function sectionProgress(top: number, height: number, viewport: number) {
  const travel = height - viewport;
  if (travel <= 0) return 0;
  return clamp(-top / travel, 0, 1);
}

/** Rapproche `current` de `target` d'un pas ; colle à la cible si l'écart est négligeable. */
export function easeToward(current: number, target: number, factor = EASING_FACTOR) {
  const gap = target - current;
  if (Math.abs(gap) <= 0.0005) return target;
  return current + gap * factor;
}

/**
 * Expression CSS 0..1 qui suit la variable --p entre `a` et `b`.
 * La scène est entièrement pilotée en CSS à partir de --p : le code ne
 * modifie qu'une seule propriété par image.
 */
export function cssCue(a: number, b: number) {
  const width = Number((b - a).toFixed(4));
  const start = Number(a.toFixed(4));
  return `clamp(0, calc((var(--p) - ${start}) / ${width}), 1)`;
}
