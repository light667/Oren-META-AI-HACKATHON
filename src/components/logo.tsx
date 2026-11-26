import { productName } from "@/i18n/fr";

/**
 * Oren, la mascotte : la tête du petit agent (antenne, cadre, écran,
 * deux yeux et un sourire). C'est le logo officiel, et la même tête que
 * le robot 3D de la vitrine (src/components/landing/oren-robot-scene.ts).
 *
 * - Par défaut, une seule couleur (currentColor) : yeux et sourire sont
 *   découpés dans l'écran, le logo marche sur n'importe quel fond.
 * - `colored` : cadre turquoise, écran encre, yeux clairs (vitrine, favicon).
 * Une seule source dans tout le projet : ce composant (et src/app/icon.svg,
 * qui en est la copie en couleurs).
 */

/** Cadre de la tête et oreilles (anneau, règle evenodd). */
export const OREN_FRAME_PATH =
  "M14 10h20a11 11 0 0 1 11 11v14a11 11 0 0 1-11 11H14A11 11 0 0 1 3 35V21a11 11 0 0 1 11-11Zm1 5a7 7 0 0 0-7 7v12a7 7 0 0 0 7 7h18a7 7 0 0 0 7-7V22a7 7 0 0 0-7-7Z";
/** Antenne : tige et boule. */
export const OREN_ANTENNA_PATH = "M22.5 5.5h3V10h-3Z M24 0.5a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z";
/** Écran plein. */
export const OREN_SCREEN_PATH =
  "M16 17h16a5 5 0 0 1 5 5v12a5 5 0 0 1-5 5H16a5 5 0 0 1-5-5V22a5 5 0 0 1 5-5Z";
/** Yeux et sourire (découpés dans l'écran, ou peints en clair). */
export const OREN_FACE_PATH =
  "M19 22.6c1.5 0 2.6 1.4 2.6 3.2S20.5 29 19 29s-2.6-1.4-2.6-3.2 1.1-3.2 2.6-3.2Z M29 22.6c1.5 0 2.6 1.4 2.6 3.2S30.5 29 29 29s-2.6-1.4-2.6-3.2 1.1-3.2 2.6-3.2Z M20.6 32.2c2.2 1.6 4.6 1.6 6.8 0l.9 1.2c-2.8 2.1-5.8 2.1-8.6 0Z";

export function LogoMark({
  className = "h-8 w-8 text-brand",
  colored = false,
}: {
  className?: string;
  /** Cadre turquoise, écran encre, yeux clairs. */
  colored?: boolean;
}) {
  if (colored) {
    return (
      <svg viewBox="0 0 48 48" className={`shrink-0 ${className}`} role="img" aria-label={productName}>
        <path d={OREN_ANTENNA_PATH} fill="var(--oren-ring, #0d9488)" />
        <path d={OREN_FRAME_PATH} fill="var(--oren-ring, #0d9488)" fillRule="evenodd" />
        <path d={OREN_SCREEN_PATH} fill="var(--oren-screen, #1f1b16)" />
        <path d={OREN_FACE_PATH} fill="var(--oren-eyes, #f4f1ea)" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 48 48" fill="currentColor" className={`shrink-0 ${className}`} role="img" aria-label={productName}>
      <path d={OREN_ANTENNA_PATH} />
      <path d={OREN_FRAME_PATH} fillRule="evenodd" />
      <path d={`${OREN_SCREEN_PATH} ${OREN_FACE_PATH}`} fillRule="evenodd" />
    </svg>
  );
}

/** Logo complet (tête d'Oren + nom). */
export function Logo({
  className = "",
  markClassName = "h-7 w-7 text-brand",
  wordmarkClassName = "font-heading text-xl font-extrabold tracking-tight text-foreground",
  showMark = true,
}: {
  className?: string;
  markClassName?: string;
  wordmarkClassName?: string;
  showMark?: boolean;
  /** Ancienne option, sans effet (gardée pour les appels existants). */
  useOfficialImage?: boolean;
}) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      {showMark && <LogoMark className={markClassName} />}
      <span className={wordmarkClassName}>{productName}</span>
    </span>
  );
}
