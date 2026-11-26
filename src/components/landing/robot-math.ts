/**
 * Calculs purs de la vitrine (testés dans tests/landing) : progression du
 * défilement et pose de la caméra autour d'Oren.
 */

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

/** Rapproche `current` de `target` d'un pas ; colle à la cible si l'écart est négligeable. */
export function easeToward(current: number, target: number, factor: number, epsilon = 0.0005) {
  const gap = target - current;
  if (Math.abs(gap) <= epsilon) return target;
  return current + gap * factor;
}

export function easeInOutCubic(t: number) {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export type Pose = {
  /** Décalage latéral de la caméra : Oren apparaît à droite du texte. */
  cameraX: number;
  cameraZ: number;
  cameraY: number;
  lookY: number;
  bodyYaw: number;
  headYaw: number;
  headPitch: number;
  headRoll: number;
};

/** Accueil : Oren en pied sur son socle, la tête penchée vers le texte. */
export const INTRO_POSE: Pose = {
  cameraX: -1.25,
  cameraZ: 11.6,
  cameraY: 1.1,
  lookY: 0.55,
  bodyYaw: -0.24,
  headYaw: -0.36,
  headPitch: 0.14,
  headRoll: 0.18,
};

/** Ce qu'il fait : gros plan sur la tête. Ses promesses : même cadrage. */
export const CLOSE_POSE: Pose = {
  cameraX: -0.55,
  cameraZ: 6.9,
  cameraY: 1.95,
  lookY: 1.72,
  bodyYaw: -0.2,
  headYaw: -0.06,
  headPitch: 0.04,
  headRoll: 0,
};

/** Seuil de défilement où l'écran d'Oren affiche un guillemet. */
export const QUOTE_FROM = 1.55;

/** Pose de la caméra et d'Oren pour une progression 0..2 (une unité par section). */
export function cameraPose(scroll: number, narrow: boolean): Pose {
  const t = easeInOutCubic(clamp(scroll, 0, 1));
  const pose = {} as Pose;
  for (const key of Object.keys(INTRO_POSE) as (keyof Pose)[]) {
    pose[key] = INTRO_POSE[key] + (CLOSE_POSE[key] - INTRO_POSE[key]) * t;
  }
  // Petits écrans : Oren au centre, et on recule pour le garder entier.
  if (narrow) {
    pose.cameraX = 0;
    pose.cameraZ *= 1.25;
  }
  return pose;
}

/** Section visible (0, 1 ou 2) d'après le défilement en hauteurs d'écran. */
export function activeSection(scroll: number, count = 3) {
  return clamp(Math.round(scroll), 0, count - 1);
}

/** Opacité de la scène 3D : elle s'efface quand les questions arrivent. */
export function sceneOpacity(scroll: number) {
  return 1 - clamp((scroll - 2.3) / 0.5, 0, 1);
}
