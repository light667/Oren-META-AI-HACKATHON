import type { SupabaseClient } from "@supabase/supabase-js";
import { CREDIT_COSTS, TRIAL_CREDITS, type CreditActivity } from "./pricing";
import { normalizeEmailIdentity } from "./email-identity";

/**
 * Crédits côté serveur (service_role). Toutes les écritures passent par
 * les fonctions SQL credit_* (migration 20261127000100_credits.sql) :
 * débit atomique, solde jamais négatif, registre en ajout seul.
 */

export interface DebitResult {
  ok: boolean;
  balance: number;
}

export interface WalletState {
  balance: number;
  unlimited: boolean;
}

function firstRow<T>(data: unknown): T | null {
  if (Array.isArray(data)) return (data[0] as T) ?? null;
  return (data as T) ?? null;
}

export async function getWallet(admin: SupabaseClient, businessId: string): Promise<WalletState> {
  const { data } = await admin
    .from("credit_wallets")
    .select("balance, unlimited")
    .eq("business_id", businessId)
    .maybeSingle();
  return { balance: Number(data?.balance ?? 0), unlimited: data?.unlimited === true };
}

/** Débite le coût d'une activité. Solde insuffisant : ok = false, rien n'est débité. */
export async function debitCredits(
  admin: SupabaseClient,
  businessId: string,
  activity: CreditActivity,
  reference?: string,
): Promise<DebitResult> {
  const { data, error } = await admin.rpc("credit_debit", {
    p_business_id: businessId,
    p_amount: CREDIT_COSTS[activity],
    p_activity: activity,
    p_reference: reference ?? null,
  });
  if (error) throw new Error(`credit_debit: ${error.message}`);
  const row = firstRow<{ ok: boolean; balance: number }>(data);
  return { ok: row?.ok === true, balance: Number(row?.balance ?? 0) };
}

/** Rend les crédits d'une activité qui a échoué (idempotent par référence). */
export async function refundCredits(
  admin: SupabaseClient,
  businessId: string,
  activity: CreditActivity,
  reference: string,
): Promise<void> {
  const { error } = await admin.rpc("credit_grant", {
    p_business_id: businessId,
    p_amount: CREDIT_COSTS[activity],
    p_kind: "refund",
    p_reference: reference,
    p_metadata: { activity },
  });
  if (error) throw new Error(`credit_grant: ${error.message}`);
}

/**
 * Crédit d'essai à la création d'un commerce : une seule fois par e-mail
 * (forme canonique) et par compte. Renvoie true s'il vient d'être accordé.
 */
export async function grantTrialCredits(
  admin: SupabaseClient,
  input: { email: string | null | undefined; userId: string; businessId: string },
): Promise<boolean> {
  const identity = input.email ? normalizeEmailIdentity(input.email) : null;
  if (!identity) return false;
  const { data, error } = await admin.rpc("credit_grant_trial", {
    p_identity_key: identity,
    p_user_id: input.userId,
    p_business_id: input.businessId,
    p_amount: TRIAL_CREDITS,
  });
  if (error) throw new Error(`credit_grant_trial: ${error.message}`);
  return data === true;
}

/**
 * Exécute une activité payante : débit d'abord (le solde ne peut pas être
 * dépassé), remboursement si l'activité échoue.
 * Renvoie null si les crédits manquent : la route répond « crédits épuisés ».
 */
export async function withCredits<T>(
  admin: SupabaseClient,
  businessId: string,
  activity: CreditActivity,
  run: () => Promise<T>,
): Promise<{ value: T } | null> {
  const reference = `${activity}:${crypto.randomUUID()}`;
  const debit = await debitCredits(admin, businessId, activity, reference);
  if (!debit.ok) return null;
  try {
    return { value: await run() };
  } catch (error) {
    await refundCredits(admin, businessId, activity, reference).catch(() => {});
    throw error;
  }
}
