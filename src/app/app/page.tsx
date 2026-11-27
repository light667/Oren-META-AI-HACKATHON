import Link from "next/link";
import { ArrowRight, CheckCircle2, Circle, ExternalLink } from "lucide-react";
import { fr } from "@/i18n/fr";
import { getStaffContext } from "@/lib/server-context";
import { createClient } from "@/lib/supabase/server";

export const instant = false;

export default async function OwnerHomePage() {
  const ctx = await getStaffContext();
  const supabase = await createClient();
  const businessId = ctx?.businessId ?? "";

  const [menuRes, infoRes, zonesRes, conversationsRes] = await Promise.all([
    supabase.from("menu_items").select("id", { count: "exact", head: true }).eq("business_id", businessId),
    supabase.from("business_info").select("opening_hours, address").eq("business_id", businessId).maybeSingle(),
    supabase.from("delivery_zones").select("id", { count: "exact", head: true }).eq("business_id", businessId),
    supabase.from("conversations").select("id", { count: "exact", head: true }).eq("business_id", businessId),
  ]);

  const info = infoRes.data as { opening_hours?: Record<string, string>; address?: string | null } | null;
  const doneById: Record<string, boolean> = {
    menu: (menuRes.count ?? 0) > 0,
    hours: Boolean(info && Object.keys(info.opening_hours ?? {}).length > 0 && info.address),
    zones: (zonesRes.count ?? 0) > 0,
    test: (conversationsRes.count ?? 0) > 0,
    share: false,
  };
  const doneCount = fr.ownerHome.checklist.filter((item) => doneById[item.id]).length;
  const slug = ctx?.business.slug ?? "";
  const progressPercent = Math.round((doneCount / fr.ownerHome.checklist.length) * 100);

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[28px] font-medium leading-tight tracking-tight sm:text-[32px]">
            {fr.ownerHome.title}
            {ctx?.business.name ? `, ${ctx.business.name}` : ""}
          </h1>
          <p className="mt-2 max-w-prose text-[15px] text-muted-foreground">{fr.ownerHome.subtitle}</p>
        </div>
        <Link
          href={`/${slug}`}
          target="_blank"
          className="inline-flex h-10 shrink-0 items-center gap-2 self-start rounded-full border border-border px-4 text-sm transition-colors hover:bg-secondary sm:self-auto"
        >
          <ExternalLink className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} aria-hidden />
          <span>{fr.ownerHome.viewPublic}</span>
        </Link>
      </div>

      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6" aria-labelledby="checklist-title">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="checklist-title" className="text-lg font-medium">
            {fr.ownerHome.checklistTitle}
          </h2>
          <p className="text-sm tabular-nums text-muted-foreground">
            {doneCount}/{fr.ownerHome.checklist.length} {fr.ownerHome.progress}
          </p>
        </div>
        <div
          className="mt-4 h-1.5 overflow-hidden rounded-full bg-secondary"
          role="progressbar"
          aria-valuenow={doneCount}
          aria-valuemin={0}
          aria-valuemax={fr.ownerHome.checklist.length}
        >
          <div className="h-full rounded-full bg-brand" style={{ width: `${progressPercent}%` }} />
        </div>

        <ol className="mt-5 divide-y divide-border border-t border-border">
          {fr.ownerHome.checklist.map((item) => {
            const done = doneById[item.id] ?? false;
            const href = item.id === "test" ? `/${slug}` : item.href;
            return (
              <li key={item.id}>
                <Link
                  href={href}
                  className="group flex min-h-12 items-center gap-3 py-3 text-[15px] transition-colors hover:text-foreground"
                >
                  {done ? (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-muted-foreground" strokeWidth={1.75} aria-hidden />
                  ) : (
                    <Circle className="h-5 w-5 shrink-0 text-muted-foreground" strokeWidth={1.75} aria-hidden />
                  )}
                  <span className={`flex-1 ${done ? "text-muted-foreground line-through" : ""}`}>{item.label}</span>
                  <ArrowRight className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} aria-hidden />
                </Link>
              </li>
            );
          })}
        </ol>
      </section>

      <Link
        href="/app/commandes"
        className="inline-flex h-12 items-center justify-center rounded-full bg-primary px-7 text-[15px] font-medium text-primary-foreground transition-colors hover:bg-primary/90"
      >
        {fr.ownerHome.goOrders}
      </Link>
    </div>
  );
}
