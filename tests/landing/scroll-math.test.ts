import { describe, expect, it } from "vitest";
import {
  PANEL_CUES,
  cssCue,
  easeToward,
  panelState,
  ramp,
  sectionProgress,
} from "@/components/landing/scroll-math";
import { fr } from "@/i18n/fr";
import { en } from "@/i18n/en";

describe("vitrine à défilement", () => {
  it("affiche le premier écran seul au chargement", () => {
    const states = PANEL_CUES.map((cue) => panelState(0, cue));
    expect(states[0]).toEqual({ opacity: 1, y: 0 });
    expect(states.slice(1).every((s) => s.opacity === 0)).toBe(true);
  });

  it("ne rend jamais deux écrans lisibles en même temps", () => {
    for (let i = 0; i <= 1000; i++) {
      const p = i / 1000;
      const visible = PANEL_CUES.filter((cue) => panelState(p, cue).opacity > 0.05);
      expect(visible.length, `progression ${p}`).toBeLessThanOrEqual(1);
    }
  });

  it("laisse un temps sans texte entre deux écrans", () => {
    for (let i = 1; i < PANEL_CUES.length; i++) {
      expect(PANEL_CUES[i][0]).toBeGreaterThan(PANEL_CUES[i - 1][3]);
    }
  });

  it("garde le dernier écran affiché en bas de la section", () => {
    const last = PANEL_CUES[PANEL_CUES.length - 1];
    expect(panelState(1, last).opacity).toBe(1);
  });

  it("calcule une progression bornée entre 0 et 1", () => {
    expect(sectionProgress(100, 4000, 800)).toBe(0);
    expect(sectionProgress(-1600, 4000, 800)).toBe(0.5);
    expect(sectionProgress(-9000, 4000, 800)).toBe(1);
    expect(sectionProgress(0, 600, 800)).toBe(0);
  });

  it("adoucit les transitions et rejoint la cible", () => {
    expect(ramp(0.5, 0, 1)).toBe(0.5);
    expect(ramp(0.1, 0.2, 0.2)).toBe(0);
    expect(ramp(0.2, 0.2, 0.2)).toBe(1);
    let shown = 0;
    for (let i = 0; i < 200 && shown !== 1; i++) shown = easeToward(shown, 1);
    expect(shown).toBe(1);
  });

  it("produit une expression CSS pilotée par --p", () => {
    expect(cssCue(0.2, 0.3)).toBe("clamp(0, calc((var(--p) - 0.2) / 0.1), 1)");
  });

  it("a un texte par écran, en français et en anglais", () => {
    expect(fr.landing.panels).toHaveLength(PANEL_CUES.length);
    expect(en.landing.panels).toHaveLength(PANEL_CUES.length);
    expect(Object.keys(en.landing).sort()).toEqual(Object.keys(fr.landing).sort());
    expect(Object.keys(en.landing.scene).sort()).toEqual(Object.keys(fr.landing.scene).sort());
  });
});
