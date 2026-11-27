import { hasProAccess } from "@/billing/checkout";
import { NextResponse } from "next/server";
import { fr } from "@/i18n/fr";
import { jsonError, requireOwner } from "@/lib/api";
import { extractMenuFromImage } from "@/lib/import/extract";
import { createLlmProvider } from "@/providers/llm";
import { withCredits } from "@/billing/credits";
import { createAdminClient } from "@/lib/supabase/admin";
import { z } from "zod";
import { MAX_IMAGE_DATA_URL_LENGTH } from "@/lib/image";
import { validationMessage } from "@/lib/validation";

export const instant = false;
export const maxDuration = 120;

const bodySchema = z.object({
  // Photo envoyée en data URL (jpeg/png/webp), taille bornée.
  image: z
    .string()
    .regex(/^data:image\/(jpeg|jpg|png|webp);base64,/, fr.setup.photoUnreadable)
    .max(MAX_IMAGE_DATA_URL_LENGTH + 100_000, fr.setup.photoTooLarge),
});

/**
 * Lecture d'une photo de menu : extraction seule, AUCUNE publication.
 * Le résultat part dans l'écran de vérification du patron.
 */
export async function POST(request: Request) {
  const auth = await requireOwner();
  if ("response" in auth) return auth.response;
  if (!(await hasProAccess(createAdminClient(), auth.ctx.businessId))) {
    return jsonError(402, fr.billing.proRequired);
  }
  const body: unknown = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return jsonError(400, validationMessage(parsed.error));

  try {
    const paid = await withCredits(createAdminClient(), auth.ctx.businessId, "photo_import", () =>
      extractMenuFromImage(createLlmProvider(), parsed.data.image),
    );
    if (!paid) return jsonError(402, fr.billing.exhausted);
    return NextResponse.json(paid.value);
  } catch {
    return jsonError(502, fr.common.error);
  }
}
