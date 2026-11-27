import { BuyButton, PaymentReturn } from "@/components/billing-actions";
import { loadWallet } from "@/components/credit-balance";
import { getPlanState } from "@/billing/checkout";
import { PLANS, formatAmount } from "@/billing/pricing";
import { fr } from "@/i18n/fr";
import { getStaffContext } from "@/lib/server-context";
import { createClient } from "@/lib/supabase/server";

export const instant = false;

const STATUS_LABEL: Record<string, string> = {
  pending: fr.billing.statusPending,
  completed: fr.billing.statusCompleted,
  failed: fr.billing.statusFailed,
  cancelled: fr.billing.statusCancelled,
  refunded: fr.billing.statusRefunded,
};

const DATE = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" });

/** Crédits et forfait : le solde, le forfait, deux offres, les derniers paiements. */
export default async function CreditsPage({
  searchParams,
}: {
  searchParams: Promise<{ paiement?: string; echec?: string }>;
}) {
  const ctx = await getStaffContext();
  if (ctx?.role !== "owner") {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <h1 className="text-[28px] font-medium tracking-tight">{fr.billing.pageTitle}</h1>
        <p className="rounded-xl border border-border bg-card px-4 py-3 text-sm">{fr.billing.ownerOnly}</p>
      </div>
    );
  }

  const params = await searchParams;
  const supabase = await createClient();
  const [wallet, plan, payments] = await Promise.all([
    loadWallet(ctx.businessId),
    getPlanState(supabase, ctx.businessId),
    supabase
      .from("billing_payments")
      .select("id, kind, amount_fcfa, credits, status, created_at")
      .eq("business_id", ctx.businessId)
      .order("created_at", { ascending: false })
      .limit(10),
  ]);
  const history = (payments.data ?? []) as {
    id: string;
    kind: "pro" | "top_up";
    amount_fcfa: number;
    credits: number;
    status: string;
    created_at: string;
  }[];
  const reference = typeof params.paiement === "string" ? params.paiement : null;

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div>
        <h1 className="text-[28px] font-medium leading-tight tracking-tight sm:text-[32px]">{fr.billing.pageTitle}</h1>
        <p className="mt-2 max-w-prose text-[15px] text-muted-foreground">{fr.billing.pageBody}</p>
      </div>

      {reference && <PaymentReturn reference={reference} failed={params.echec === "1"} />}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-sm text-muted-foreground">{fr.billing.balanceTitle}</p>
          <p className="mt-2 text-[40px] font-medium leading-none tracking-tight tabular-nums">
            {wallet.unlimited ? fr.billing.unlimited : formatAmount(wallet.balance)}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-sm text-muted-foreground">{fr.billing.planTitle}</p>
          <p className="mt-2 text-[22px] font-medium leading-tight">
            {plan.isPro && plan.proUntil
              ? fr.billing.planProUntil.replace("{date}", DATE.format(new Date(plan.proUntil)))
              : fr.billing.planFree}
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <section className="flex flex-col rounded-2xl border-2 border-brand bg-card p-5">
          <h2 className="text-[15px] font-medium">{fr.billing.kindPro}</h2>
          <p className="mt-2 flex items-baseline gap-1.5">
            <span className="text-[32px] font-medium leading-none tracking-tight tabular-nums">
              {formatAmount(PLANS.pro.priceFcfa)}
            </span>
            <span className="text-sm text-muted-foreground">
              {fr.common.currency} {fr.billing.perMonth}
            </span>
          </p>
          <p className="mt-2 flex-1 text-[15px] text-muted-foreground">
            {fr.billing.proOffer.replace("{credits}", formatAmount(PLANS.pro.monthlyCredits))}
          </p>
          <div className="mt-5">
            <BuyButton kind="pro" primary label={plan.isPro ? fr.billing.renewPro : fr.billing.buyPro} />
          </div>
        </section>
        <section className="flex flex-col rounded-2xl border border-border bg-card p-5">
          <h2 className="text-[15px] font-medium">{fr.billing.kindTopUp}</h2>
          <p className="mt-2 flex items-baseline gap-1.5">
            <span className="text-[32px] font-medium leading-none tracking-tight tabular-nums">
              {formatAmount(PLANS.topUp.priceFcfa)}
            </span>
            <span className="text-sm text-muted-foreground">{fr.common.currency}</span>
          </p>
          <p className="mt-2 flex-1 text-[15px] text-muted-foreground">
            {fr.billing.topUpOffer.replace("{credits}", formatAmount(PLANS.topUp.credits))}
          </p>
          <div className="mt-5">
            <BuyButton kind="top_up" label={fr.billing.buyTopUp} />
          </div>
        </section>
      </div>

      <section aria-labelledby="history-title">
        <h2 id="history-title" className="text-lg font-medium">
          {fr.billing.historyTitle}
        </h2>
        {history.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">{fr.billing.historyEmpty}</p>
        ) : (
          <ul className="mt-3 divide-y divide-border border-y border-border">
            {history.map((payment) => (
              <li key={payment.id} className="flex items-center justify-between gap-4 py-3 text-[15px]">
                <div className="min-w-0">
                  <p>{payment.kind === "pro" ? fr.billing.kindPro : fr.billing.kindTopUp}</p>
                  <p className="text-[13px] text-muted-foreground">{DATE.format(new Date(payment.created_at))}</p>
                </div>
                <div className="text-right">
                  <p className="tabular-nums">
                    {formatAmount(payment.amount_fcfa)} {fr.common.currency}
                  </p>
                  <p className="text-[13px] text-muted-foreground">{STATUS_LABEL[payment.status] ?? payment.status}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
