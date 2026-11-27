/**
 * Barème des crédits (entiers, jamais de décimaux).
 *
 * Un crédit = une unité de travail de l'IA. Le code décide du coût de
 * chaque activité ; le modèle n'intervient jamais dans le calcul.
 * Le prix d'un crédit en FCFA (recharges, forfait Pro) arrive à l'étape
 * suivante, avec GeniusPay.
 */

/** Crédits offerts une seule fois par identité vérifiée, à la création du commerce. */
export const TRIAL_CREDITS = 200;

/** Coût de chaque activité, en crédits. */
export const CREDIT_COSTS = {
  /** Une réponse de l'agent à un client. */
  chat_reply: 1,
  /** Une réponse libre lue pendant la mise en route guidée. */
  setup_interview: 1,
  /** Une note vocale transcrite puis lue. */
  voice_import: 5,
  /** Une photo (catalogue, menu, tarifs) lue et transformée en fiche. */
  photo_import: 10,
} as const;

export type CreditActivity = keyof typeof CREDIT_COSTS;

/** Sous ce seuil, l'espace patron prévient que les crédits vont manquer. */
export const LOW_BALANCE = 30;

export type BalanceLevel = "ok" | "low" | "empty";

export function balanceLevel(balance: number, unlimited = false): BalanceLevel {
  if (unlimited) return "ok";
  if (balance <= 0) return "empty";
  if (balance < LOW_BALANCE) return "low";
  return "ok";
}
