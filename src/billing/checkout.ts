import type { SupabaseClient } from "@supabase/supabase-js";
import { GeniusPayClient, geniusPayConfigFromEnv } from "@/providers/payment/geniuspay";
import { PLANS } from "./pricing";

/**
 * Paiements Oren (recharges et forfait Pro) via GeniusPay.
 * Le code fixe le montant et les crédits ; un paiement n'est validé
 * qu'après relecture chez GeniusPay (statut « completed », montant exact),
 * par la fonction SQL billing_complete_payment (une seule fois).
 */

export type PurchaseKind = "top_up" | "pro";

export interface PlanState {
  isPro: boolean;
  proUntil: string | null;
}

export function purchaseFor(kind: PurchaseKind): { amountFcfa: number; credits: number } {
  return kind === "pro"
    ? { amountFcfa: PLANS.pro.priceFcfa, credits: PLANS.pro.monthlyCredits }
    : { amountFcfa: PLANS.topUp.priceFcfa, credits: PLANS.topUp.credits };
}

export function createGeniusPayClient(): GeniusPayClient | null {
  const config = geniusPayConfigFromEnv();
  return config ? new GeniusPayClient(config) : null;
}

/** Forfait de l'entreprise (Pro tant que pro_until est dans le futur). */
export async function getPlanState(
  client: SupabaseClient,
  businessId: string,
  now: Date = new Date(),
): Promise<PlanState> {
  const { data } = await client
    .from("business_plans")
    .select("pro_until")
    .eq("business_id", businessId)
    .maybeSingle();
  const proUntil = (data?.pro_until as string | null | undefined) ?? null;
  return { isPro: proUntil !== null && new Date(proUntil) > now, proUntil };
}

/**
 * Ouvre un paiement : ligne « pending » chez nous, puis page de paiement
 * GeniusPay. Renvoie l'adresse où envoyer le patron.
 */
export async function startCheckout(
  admin: SupabaseClient,
  gateway: GeniusPayClient,
  input: {
    businessId: string;
    businessName: string;
    userId: string;
    email: string | null;
    kind: PurchaseKind;
    returnBaseUrl: string;
    descriptions: Record<PurchaseKind, string>;
  },
): Promise<{ checkoutUrl: string; externalReference: string }> {
  const { amountFcfa, credits } = purchaseFor(input.kind);
  const externalReference = `oren-${input.kind === "pro" ? "pro" : "recharge"}-${crypto.randomUUID()}`;

  const { error: insertError } = await admin.from("billing_payments").insert({
    business_id: input.businessId,
    kind: input.kind,
    amount_fcfa: amountFcfa,
    credits,
    external_reference: externalReference,
    created_by: input.userId,
  });
  if (insertError) throw new Error(`billing_payments: ${insertError.message}`);

  const back = `${input.returnBaseUrl}/app/credits?paiement=${encodeURIComponent(externalReference)}`;
  try {
    const payment = await gateway.createPayment({
      amountFcfa,
      externalReference,
      description: `${input.descriptions[input.kind]} · ${input.businessName}`,
      successUrl: back,
      errorUrl: `${back}&echec=1`,
      customer: input.email ? { email: input.email, name: input.businessName } : undefined,
      metadata: { oren_reference: externalReference, business_id: input.businessId, kind: input.kind },
    });
    if (!payment.checkoutUrl) throw new Error("GeniusPay : pas de page de paiement");
    await admin
      .from("billing_payments")
      .update({
        provider_reference: payment.reference || null,
        checkout_url: payment.checkoutUrl,
        environment: payment.environment,
      })
      .eq("external_reference", externalReference);
    return { checkoutUrl: payment.checkoutUrl, externalReference };
  } catch (error) {
    await admin.rpc("billing_mark_payment", { p_external_reference: externalReference, p_status: "failed" });
    throw error;
  }
}

export interface SettleResult {
  status: "pending" | "completed" | "failed" | "cancelled" | "refunded" | "unknown";
  applied: boolean;
}

/**
 * Met un paiement à jour depuis GeniusPay (webhook ou retour du patron).
 * Ne crédite que si GeniusPay confirme « completed » pour CETTE référence
 * et le montant exact ; sinon rien n'est crédité.
 */
export async function settlePayment(
  admin: SupabaseClient,
  gateway: GeniusPayClient,
  externalReference: string,
): Promise<SettleResult> {
  const { data: row } = await admin
    .from("billing_payments")
    .select("status, provider_reference, amount_fcfa")
    .eq("external_reference", externalReference)
    .maybeSingle();
  if (!row) return { status: "unknown", applied: false };
  if (row.status !== "pending") return { status: row.status, applied: false };
  if (!row.provider_reference) return { status: "pending", applied: false };

  const remote = await gateway.getPayment(row.provider_reference as string);
  if (remote.externalReference && remote.externalReference !== externalReference) {
    throw new Error("GeniusPay : référence inattendue");
  }

  if (remote.status === "completed") {
    if (remote.amount !== row.amount_fcfa) throw new Error("GeniusPay : montant inattendu");
    const { data, error } = await admin.rpc("billing_complete_payment", {
      p_external_reference: externalReference,
      p_provider_reference: remote.reference,
      p_amount_paid: remote.amount,
      p_environment: remote.environment,
    });
    if (error) throw new Error(`billing_complete_payment: ${error.message}`);
    const result = (Array.isArray(data) ? data[0] : data) as { applied?: boolean } | null;
    return { status: "completed", applied: result?.applied === true };
  }
  if (remote.status === "failed" || remote.status === "cancelled") {
    await admin.rpc("billing_mark_payment", { p_external_reference: externalReference, p_status: remote.status });
    return { status: remote.status, applied: false };
  }
  return { status: "pending", applied: false };
}

/**
 * Fonctions Pro (photos, voix, équipe) : ouvertes si l'entreprise est Pro,
 * ou illimitée (démo publique). Lu avec le client serveur (service_role).
 */
export async function hasProAccess(admin: SupabaseClient, businessId: string): Promise<boolean> {
  const [plan, wallet] = await Promise.all([
    getPlanState(admin, businessId),
    admin.from("credit_wallets").select("unlimited").eq("business_id", businessId).maybeSingle(),
  ]);
  return plan.isPro || wallet.data?.unlimited === true;
}
