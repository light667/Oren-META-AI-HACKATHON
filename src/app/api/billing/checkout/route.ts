import { NextResponse } from "next/server";
import { z } from "zod";
import { createGeniusPayClient, startCheckout } from "@/billing/checkout";
import { fr } from "@/i18n/fr";
import { jsonError, requireOwner } from "@/lib/api";
import { siteUrl } from "@/lib/site-url";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentUser } from "@/lib/server-context";

const bodySchema = z.object({ kind: z.enum(["top_up", "pro"]) });

/**
 * Démarre un paiement (recharge ou forfait Pro) : réservé au patron.
 * Le montant vient du code (PLANS), jamais de la requête.
 */
export async function POST(request: Request) {
  const auth = await requireOwner();
  if ("response" in auth) return auth.response;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(400, fr.common.error);

  const gateway = createGeniusPayClient();
  if (!gateway) return jsonError(503, fr.billing.paymentUnavailable);
  const user = await getCurrentUser();
  if (!user) return jsonError(401, fr.auth.callbackError);

  try {
    const { checkoutUrl } = await startCheckout(createAdminClient(), gateway, {
      businessId: auth.ctx.businessId,
      businessName: auth.ctx.business.name,
      userId: user.id,
      email: user.email ?? null,
      kind: parsed.data.kind,
      returnBaseUrl: siteUrl(),
      descriptions: { pro: fr.billing.descriptionPro, top_up: fr.billing.descriptionTopUp },
    });
    return NextResponse.json({ checkoutUrl });
  } catch {
    return jsonError(502, fr.billing.paymentStartError);
  }
}
