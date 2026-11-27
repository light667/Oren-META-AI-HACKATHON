import { describe, expect, it } from "vitest";
import type { Pose } from "@/components/landing/robot-math";
import {
  CLOSE_POSE,
  INTRO_POSE,
  QUOTE_FROM,
  activeSection,
  cameraPose,
  easeInOutCubic,
  easeToward,
  sceneOpacity,
} from "@/components/landing/robot-math";
import { fr } from "@/i18n/fr";
import { en } from "@/i18n/en";

function expectPose(actual: Pose, expected: Pose) {
  for (const key of Object.keys(expected) as (keyof Pose)[]) {
    expect(actual[key], key).toBeCloseTo(expected[key], 6);
  }
}

describe("vitrine : Oren en 3D", () => {
  it("montre Oren en pied à l'accueil, puis la tête en gros plan", () => {
    expectPose(cameraPose(0, true), { ...INTRO_POSE, cameraZ: INTRO_POSE.cameraZ * 1.25 });
    expectPose(cameraPose(1, true), { ...CLOSE_POSE, cameraZ: CLOSE_POSE.cameraZ * 1.25 });
    // Troisième écran : même cadrage, seul le visage change (guillemet).
    expectPose(cameraPose(2, true), cameraPose(1, true));
    expect(QUOTE_FROM).toBeGreaterThan(1);
    expect(QUOTE_FROM).toBeLessThan(2);
  });

  it("passe d'un état à l'autre sans saut", () => {
    let previous = cameraPose(0, false).cameraZ;
    for (let i = 1; i <= 100; i++) {
      const z = cameraPose(i / 100, false).cameraZ;
      expect(Math.abs(z - previous)).toBeLessThan(0.2);
      previous = z;
    }
    expect(easeInOutCubic(0.5)).toBeCloseTo(0.5);
  });

  it("garde Oren à droite du texte, quel que soit le format", () => {
    for (const aspect of [1.2, 16 / 9, 2.4]) {
      for (const scroll of [0, 1]) {
        const pose = cameraPose(scroll, false, aspect);
        const visibleWidth = 2 * Math.tan((15 * Math.PI) / 180) * pose.cameraZ * aspect;
        // Centre d'Oren en part de la largeur de l'écran (0 = bord gauche).
        const center = 0.5 - pose.cameraX / visibleWidth;
        expect(center).toBeGreaterThanOrEqual(0.63);
        expect(center).toBeLessThanOrEqual(0.69);
        // La tête (1,5 unité de large) ne dépasse jamais 30 % de la largeur.
        expect(1.5 / visibleWidth).toBeLessThanOrEqual(0.3);
      }
    }
  });

  it("garde Oren entier et centré sur petit écran", () => {
    const narrow = cameraPose(0, true);
    expect(narrow.cameraX).toBe(0);
    expect(narrow.cameraZ).toBeCloseTo(INTRO_POSE.cameraZ * 1.25);
  });

  it("efface la scène quand les questions arrivent", () => {
    expect(sceneOpacity(0)).toBe(1);
    expect(sceneOpacity(2)).toBe(1);
    expect(sceneOpacity(3)).toBe(0);
  });

  it("repère la section visible et rejoint la cible", () => {
    expect(activeSection(0)).toBe(0);
    expect(activeSection(1.2)).toBe(1);
    expect(activeSection(9)).toBe(2);
    let value = 0;
    for (let i = 0; i < 500 && value !== 2; i++) value = easeToward(value, 2, 0.08);
    expect(value).toBe(2);
  });

  it("a les mêmes textes en français et en anglais", () => {
    expect(fr.landing.sections).toHaveLength(3);
    expect(Object.keys(en.landing).sort()).toEqual(Object.keys(fr.landing).sort());
    // Un écran = une petite ligne, un titre (sur deux lignes au plus), une phrase. Rien d'autre.
    for (const screen of [fr.landing.intro, fr.landing.actions, en.landing.intro, en.landing.actions]) {
      expect(Object.keys(screen).sort()).toEqual(["body", "eyebrow", "titleA", "titleB"]);
    }
    expect(en.landing.promises.items).toHaveLength(fr.landing.promises.items.length);
  });

  it("ne parle plus seulement de restaurant", () => {
    const visible = JSON.stringify([fr.landing.intro, fr.landing.actions, fr.landing.promises]);
    expect(visible).not.toMatch(/restaurant|menu|plat/i);
  });
});
