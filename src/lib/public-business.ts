import { cacheLife, cacheTag, revalidateTag } from "next/cache";
import { SupabaseAssistantStore } from "@/core/supabase-store";
import { getBusinessOpenStatus } from "@/lib/opening-hours";

/**
 * Données publiques d'une entreprise (page /[slug] du client).
 *
 * Mises en cache une minute et étiquetées par entreprise : la page
 * s'ouvre sans attendre la base, et toute modification du patron
 * (menu, horaires, zones, réglages) invalide l'étiquette aussitôt
 * (voir refreshPublicBusiness). Sans durée de vie, la page restait
 * figée sur sa première version pendant des jours.
 */

export interface PublicBusinessData {
  id: string;
  slug: string;
  name: string;
  timezone: string;
  whatsappDigits: string | null;
  openingHours: Record<string, string>;
  isOpen: boolean;
  todayHours: string | null;
  menuItems: {
    id: string;
    name: string;
    description: string | null;
    priceFcfa: number;
    category: string;
    available: boolean;
  }[];
}

const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Un chemin comme /favicon.ico ou /wp-login.php n'est pas une adresse d'entreprise : pas de requête en base. */
export function isValidSlug(slug: string): boolean {
  return slug.length >= 3 && slug.length <= 60 && SLUG_PATTERN.test(slug);
}

export function publicBusinessTag(slug: string): string {
  return `public-business:${slug}`;
}

export async function getPublicBusiness(slug: string): Promise<PublicBusinessData | null> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 60, expire: 300 });
  cacheTag(publicBusinessTag(slug));

  if (!isValidSlug(slug)) return null;
  const store = new SupabaseAssistantStore();
  const business = await store.getBusinessBySlug(slug);
  if (!business) return null;

  const [info, menu] = await Promise.all([
    store.getBusinessInfo(business.id),
    store.listMenuItems(business.id),
  ]);

  const config = business.config as { timezone?: unknown; phone?: unknown };
  const timezone = typeof config.timezone === "string" ? config.timezone : "Africa/Lome";
  const digits = typeof config.phone === "string" ? config.phone.replace(/\D/g, "") : "";
  const openingHours = info?.openingHours ?? {};
  const { isOpen, todayHours } = getBusinessOpenStatus(openingHours, timezone);

  return {
    id: business.id,
    slug: business.slug,
    name: business.name,
    timezone,
    whatsappDigits: digits.length >= 8 ? digits : null,
    openingHours,
    isOpen,
    todayHours,
    menuItems: menu.map((item) => ({
      id: item.id,
      name: item.name,
      description: item.description,
      priceFcfa: item.priceFcfa,
      category: item.category,
      available: item.available,
    })),
  };
}

/** À appeler après toute écriture du patron visible par ses clients. */
export function refreshPublicBusiness(slug: string): void {
  try {
    revalidateTag(publicBusinessTag(slug), { expire: 0 });
  } catch {
    // Hors requête (tests, scripts) : rien à invalider.
  }
}
