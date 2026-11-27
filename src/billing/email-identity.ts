import { DISPOSABLE_EMAIL_DOMAINS } from "./disposable-domains";

/**
 * Identité d'essai : l'e-mail ramené à sa forme canonique, pour qu'une
 * même boîte ne reçoive le crédit d'essai qu'une fois.
 * - minuscules, espaces retirés ;
 * - « +étiquette » retirée (jean+test@… = jean@…) ;
 * - Gmail : points ignorés (j.e.a.n@gmail.com = jean@gmail.com),
 *   googlemail.com = gmail.com.
 */
export function normalizeEmailIdentity(email: string): string | null {
  const trimmed = email.trim().toLowerCase();
  const at = trimmed.lastIndexOf("@");
  if (at <= 0 || at === trimmed.length - 1) return null;
  let local = trimmed.slice(0, at);
  let domain = trimmed.slice(at + 1);
  const plus = local.indexOf("+");
  if (plus >= 0) local = local.slice(0, plus);
  if (domain === "googlemail.com") domain = "gmail.com";
  if (domain === "gmail.com") local = local.replace(/\./g, "");
  if (!local || !domain.includes(".")) return null;
  return `${local}@${domain}`;
}

/** Domaine de l'adresse, sous-domaines compris (a.b.yopmail.com → yopmail.com reconnu). */
export function isDisposableEmail(email: string): boolean {
  const at = email.lastIndexOf("@");
  if (at < 0) return false;
  const parts = email.slice(at + 1).trim().toLowerCase().split(".");
  for (let i = 0; i < parts.length - 1; i += 1) {
    if (DISPOSABLE_EMAIL_DOMAINS.has(parts.slice(i).join("."))) return true;
  }
  return false;
}
