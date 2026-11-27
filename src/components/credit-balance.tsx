import { Coins } from "lucide-react";
import { getWallet, type WalletState } from "@/billing/credits";
import { balanceLevel } from "@/billing/pricing";
import { fr } from "@/i18n/fr";
import { createClient } from "@/lib/supabase/server";

// Numéro WhatsApp de contact (chiffres, format wa.me). Absent : lien masqué.
const CONTACT_WHATSAPP = (process.env.NEXT_PUBLIC_CONTACT_WHATSAPP ?? "").replace(/\D/g, "");

/** Solde lu avec la session du membre (RLS : son entreprise seulement). */
export async function loadWallet(businessId: string): Promise<WalletState> {
  const supabase = await createClient();
  return getWallet(supabase, businessId).catch(() => ({ balance: 0, unlimited: false }));
}

/** Pastille discrète : le nombre de crédits restants. */
export function CreditChip({ wallet }: { wallet: WalletState }) {
  const level = balanceLevel(wallet.balance, wallet.unlimited);
  const tone =
    level === "empty"
      ? "border-destructive/40 text-destructive"
      : level === "low"
        ? "border-warning/40 text-warning"
        : "border-border/60 text-muted-foreground";
  return (
    <span
      className={`inline-flex h-7 items-center gap-1.5 rounded-lg border px-2 text-xs font-medium tabular-nums ${tone}`}
      title={fr.billing.balanceLabel}
    >
      <Coins className="h-3.5 w-3.5" aria-hidden />
      <span className="sr-only">{fr.billing.balanceLabel} :</span>
      {wallet.unlimited ? fr.billing.unlimited : wallet.balance}
    </span>
  );
}

/** Bandeau en haut de l'espace quand les crédits manquent ou vont manquer. */
export function CreditBanner({ wallet }: { wallet: WalletState }) {
  const level = balanceLevel(wallet.balance, wallet.unlimited);
  if (level === "ok") return null;
  const text =
    level === "empty" ? fr.billing.emptyBanner : fr.billing.lowBanner.replace("{n}", String(wallet.balance));
  return (
    <div
      role="status"
      className={`mb-6 flex flex-col gap-2 rounded-xl border px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between ${
        level === "empty" ? "border-destructive/30 bg-destructive/5" : "border-warning/30 bg-warning/5"
      }`}
    >
      <p>
        {text} <span className="text-muted-foreground">{fr.billing.topUpSoon}</span>
      </p>
      {CONTACT_WHATSAPP && (
        <a
          className="shrink-0 font-medium underline underline-offset-4"
          href={`https://wa.me/${CONTACT_WHATSAPP}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          {fr.billing.contactToTopUp}
        </a>
      )}
    </div>
  );
}
