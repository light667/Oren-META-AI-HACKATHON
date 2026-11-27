import { NextResponse } from "next/server";
import { z } from "zod";
import { createGeniusPayClient, settlePayment } from "@/billing/checkout";
import { fr } from "@/i18n/fr";
import { jsonError, requireOwner } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";

const bodySchema = z.object({ reference: z.string().trim().min(8).max(120) });

/**
 * Retour du patron après la page de paiement : on relit le paiement chez
 * GeniusPay sans attendre le webhook (utile aussi en local, où GeniusPay
 * ne peut pas joindre le serveur). Seulement pour son propre commerce.
 */
export async function POST(request: Request) {
  const auth = await requireOwner();
  if ("response" in auth) return auth.response;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(400, fr.common.error);

  const admin = createAdminClient();
  const { data: payment } = await admin
    .from("billing_payments")
    .select("business_id")
    .eq("external_reference", parsed.data.reference)
    .maybeSingle();
  if (!payment || payment.business_id !== auth.ctx.businessId) return jsonError(404, fr.common.error);

  const gateway = createGeniusPayClient();
  if (!gateway) return jsonError(503, fr.billing.paymentUnavailable);
  try {
    return NextResponse.json(await settlePayment(admin, gateway, parsed.data.reference));
  } catch {
    return jsonError(502, fr.common.error);
  }
}
