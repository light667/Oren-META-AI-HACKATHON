import { NextResponse } from "next/server";
import { createGeniusPayClient, settlePayment } from "@/billing/checkout";
import { geniusPayConfigFromEnv, verifyWebhookSignature } from "@/providers/payment/geniuspay";
import { createAdminClient } from "@/lib/supabase/admin";

export const instant = false;

/**
 * Webhook GeniusPay. Rien n'est cru sur parole :
 * 1. signature HMAC vérifiée sur le corps brut (sinon 401) ;
 * 2. le paiement est retrouvé chez nous par sa référence ;
 * 3. il est RELU chez GeniusPay avant tout crédit (settlePayment).
 * Un échec temporaire renvoie 500 pour que GeniusPay réessaie : la
 * validation est idempotente, un paiement n'est jamais crédité deux fois.
 */
export async function POST(request: Request) {
  const config = geniusPayConfigFromEnv();
  if (!config?.webhookSecret) {
    return NextResponse.json({ error: "webhook_not_configured" }, { status: 503 });
  }
  const rawBody = await request.text();
  const valid = verifyWebhookSignature({
    rawBody,
    timestamp: request.headers.get("x-webhook-timestamp"),
    signature: request.headers.get("x-webhook-signature"),
    secret: config.webhookSecret,
  });
  if (!valid) return NextResponse.json({ error: "invalid_signature" }, { status: 401 });

  let event: { data?: { transaction?: Record<string, unknown> } };
  try {
    event = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }
  const transaction = event.data?.transaction ?? {};
  const metadata = (transaction.metadata ?? {}) as Record<string, unknown>;
  const providerReference = typeof transaction.reference === "string" ? transaction.reference : null;

  const admin = createAdminClient();
  let externalReference =
    typeof transaction.external_reference === "string"
      ? transaction.external_reference
      : typeof metadata.oren_reference === "string"
        ? metadata.oren_reference
        : null;
  if (!externalReference && providerReference) {
    const { data } = await admin
      .from("billing_payments")
      .select("external_reference")
      .eq("provider_reference", providerReference)
      .maybeSingle();
    externalReference = (data?.external_reference as string | undefined) ?? null;
  }
  // Paiement d'un autre produit du même compte marchand : ignoré.
  if (!externalReference) return NextResponse.json({ ok: true, ignored: true });

  const gateway = createGeniusPayClient();
  if (!gateway) return NextResponse.json({ error: "not_configured" }, { status: 503 });
  try {
    const result = await settlePayment(admin, gateway, externalReference);
    return NextResponse.json({ ok: true, status: result.status });
  } catch {
    return NextResponse.json({ error: "retry" }, { status: 500 });
  }
}
