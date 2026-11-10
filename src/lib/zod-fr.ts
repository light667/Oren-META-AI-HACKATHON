import { z } from "zod";
import { fr } from "@/i18n/fr";

/**
 * Messages de validation par défaut en français.
 * Sans ceci, une règle sans message explicite (ex. `.max(120)`) remonte
 * le texte anglais de Zod jusqu'à l'écran (« Too big: expected string
 * to have <=120 characters »). Un message posé sur le schéma garde la
 * priorité : ce réglage n'est que le filet par défaut.
 */
z.config({
  customError: (issue) => {
    if (issue.code === "too_big") {
      const template =
        issue.origin === "string" ? fr.validation.tooLong : fr.validation.numberTooBig;
      return template.replace("{max}", String(issue.maximum));
    }
    if (issue.code === "too_small") {
      if (issue.origin === "string") {
        return Number(issue.minimum) <= 1
          ? fr.common.required
          : fr.validation.tooShort.replace("{min}", String(issue.minimum));
      }
      return fr.validation.numberTooSmall.replace("{min}", String(issue.minimum));
    }
    if (issue.code === "invalid_type" && (issue.input === undefined || issue.input === null)) {
      return fr.common.required;
    }
    return fr.validation.invalid;
  },
});

/** Premier message d'erreur lisible d'une validation échouée. */
export function validationMessage(error: z.ZodError, fallback: string = fr.common.error): string {
  return error.issues[0]?.message || fallback;
}
