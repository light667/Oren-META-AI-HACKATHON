import { hasProAccess } from "@/billing/checkout";
import { NextResponse } from "next/server";
import { fr } from "@/i18n/fr";
import { jsonError, requireOwner } from "@/lib/api";
import { extractInfoFromTranscript } from "@/lib/import/extract";
import { createLlmProvider } from "@/providers/llm";
import { withCredits } from "@/billing/credits";
import { createAdminClient } from "@/lib/supabase/admin";

export const instant = false;
export const maxDuration = 120;

/**
 * Message vocal du patron : transcription (muse-voice-transcribe),
 * puis extraction des informations. Aucune publication ici non plus.
 * L'audio attendu est un WAV PCM (l'enregistreur du navigateur en
 * produit directement) ; les autres formats sont refusés proprement.
 */
export async function POST(request: Request) {
  const auth = await requireOwner();
  if ("response" in auth) return auth.response;
  if (!(await hasProAccess(createAdminClient(), auth.ctx.businessId))) {
    return jsonError(402, fr.billing.proRequired);
  }

  const form = await request.formData().catch(() => null);
  const file = form?.get("audio");
  if (!(file instanceof File)) return jsonError(400, fr.common.error);
  // 2 minutes en WAV 16 kHz mono = 3,8 Mo ; l'hébergeur coupe à 4,5 Mo.
  if (file.size > 4_200_000) return jsonError(413, fr.setup.voiceTooLong);

  const llm = createLlmProvider();
  try {
    const data = new Uint8Array(await file.arrayBuffer());
    const paid = await withCredits(createAdminClient(), auth.ctx.businessId, "voice_import", async () => {
      const transcription = await llm.transcribe({
        data,
        filename: file.name || "voix.wav",
        mimeType: file.type || "audio/wav",
        languageBias: ["French"],
      });
      const extracted = await extractInfoFromTranscript(llm, transcription.text);
      return { transcript: transcription.text, ...extracted };
    });
    if (!paid) return jsonError(402, fr.billing.exhausted);
    return NextResponse.json(paid.value);
  } catch {
    return jsonError(502, fr.common.error);
  }
}
