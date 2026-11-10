import { cache } from "react";
import type { User } from "@supabase/supabase-js";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";

export interface StaffContext {
  /** Identité issue du jeton de session vérifié (signature contrôlée). */
  user: { id: string; email: string | null };
  staffId: string;
  businessId: string;
  role: "owner" | "staff";
  business: {
    id: string;
    name: string;
    slug: string;
    business_type: string;
    enabled_capabilities: string[];
  };
}

/**
 * Utilisateur connecté complet (métadonnées à jour), ou null.
 * Interroge le serveur d'authentification : réservé à l'accueil
 * (/bienvenue) et à la création d'entreprise, qui lisent les
 * métadonnées d'invitation. Les pages courantes passent par
 * getStaffContext, qui n'a pas besoin de cet aller-retour.
 */
export const getCurrentUser = cache(async (): Promise<User | null> => {
  // Session propre à chaque requête : jamais pré-rendue (Supabase lit
  // l'horloge pour valider le jeton, interdit pendant le pré-rendu).
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
});

/**
 * Contexte complet du membre connecté : sa ligne staff + son entreprise.
 *
 * Rapidité : l'identité vient de la signature du jeton, vérifiée sur
 * place (clés publiques du projet, mises en cache) — plus d'appel au
 * serveur d'authentification à chaque page. Le membre et son entreprise
 * sont lus en UNE requête, et le résultat est partagé par tout le rendu
 * (layout + page) grâce à `cache`.
 *
 * Sécurité : les lectures passent par le client de session (RLS). Si la
 * RLS ne laisse rien passer, le contexte est null, comme il se doit.
 */
export const getStaffContext = cache(async (): Promise<StaffContext | null> => {
  await connection();
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (!userId) return null;

  const { data: staff } = await supabase
    .from("staff")
    .select(
      "id, business_id, role, business:businesses(id, name, slug, business_type, enabled_capabilities)",
    )
    .eq("user_id", userId)
    .maybeSingle();
  if (!staff) return null;

  const joined = staff.business as unknown;
  const business = (Array.isArray(joined) ? joined[0] : joined) as
    | StaffContext["business"]
    | null
    | undefined;
  if (!business) return null;

  const email = claimsData.claims.email;
  return {
    user: { id: userId, email: typeof email === "string" ? email : null },
    staffId: staff.id as string,
    businessId: staff.business_id as string,
    role: staff.role as "owner" | "staff",
    business,
  };
});
