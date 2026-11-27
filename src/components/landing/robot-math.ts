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
  /**
   * Décalage latéral de la caméra (unités 3D). Calculé par cameraPose à
   * partir de SHIFT pour qu'Oren reste à droite du texte quel que soit le
   * format de l'écran.
   */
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
  cameraX: 0,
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
  cameraX: 0,
  cameraZ: 6.9,
  cameraY: 1.95,
  lookY: 1.72,
  bodyYaw: -0.2,
  headYaw: -0.06,
  headPitch: 0.04,
  headRoll: 0,
};

/** Position d'Oren sur grand écran : part de la largeur visible à droite du centre. */
export const SHIFT = { intro: 0.14, close: 0.18 };

/** Champ vertical de la caméra (degrés). */
export const FOV = 30;

/** Seuil de défilement où l'écran d'Oren affiche un guillemet. */
export const QUOTE_FROM = 1.55;

/**
 * Pose de la caméra et d'Oren pour une progression 0..2 (une unité par
 * section). `aspect` = largeur / hauteur de la fenêtre.
 */
export function cameraPose(scroll: number, narrow: boolean, aspect = 16 / 9): Pose {
  const t = easeInOutCubic(clamp(scroll, 0, 1));
  const pose = {} as Pose;
  for (const key of Object.keys(INTRO_POSE) as (keyof Pose)[]) {
    pose[key] = INTRO_POSE[key] + (CLOSE_POSE[key] - INTRO_POSE[key]) * t;
  }
  // Petits écrans : Oren au centre, et on recule pour le garder entier.
  if (narrow) {
    pose.cameraZ *= 1.25;
    return pose;
  }
  // Grand écran presque carré : on recule pour que la tête ne mange pas le texte.
  pose.cameraZ *= clamp(1.55 / aspect, 1, 1.5);
  // Puis on décale la caméra d'une part fixe de la largeur visible.
  const visibleWidth = 2 * Math.tan(((FOV / 2) * Math.PI) / 180) * pose.cameraZ * aspect;
  const shift = SHIFT.intro + (SHIFT.close - SHIFT.intro) * t;
  pose.cameraX = -shift * visibleWidth;
  return pose;
}

/** Section visible (0, 1 ou 2) d'après le défilement en hauteurs d'écran. */
export function activeSection(scroll: number, count = 3) {
  return clamp(Math.round(scroll), 0, count - 1);
}

/** Opacité de la scène 3D : elle s'efface quand les tarifs arrivent. */
export function sceneOpacity(scroll: number) {
  return 1 - clamp((scroll - 2.2) / 0.4, 0, 1);
}

/** Le rail des sections n'a de sens que pendant les trois écrans d'Oren. */
export function railVisible(scroll: number) {
  return scroll < 2.5;
}
