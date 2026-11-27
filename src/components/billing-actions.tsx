"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useI18n } from "@/i18n/context";

type Kind = "top_up" | "pro";

/** Bouton d'achat : ouvre la page de paiement GeniusPay. */
export function BuyButton({ kind, label, primary }: { kind: Kind; label: string; primary?: boolean }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function buy() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind }),
      });
      const data = (await response.json().catch(() => null)) as { checkoutUrl?: string; error?: string } | null;
      if (!response.ok || !data?.checkoutUrl) throw new Error(data?.error ?? t.billing.paymentStartError);
      window.location.assign(data.checkoutUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.billing.paymentStartError);
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={buy}
        disabled={busy}
        className={`inline-flex h-12 w-full items-center justify-center rounded-full px-6 text-[15px] font-medium transition-colors disabled:opacity-60 ${
          primary
            ? "bg-primary text-primary-foreground hover:bg-primary/90"
            : "border border-border hover:bg-secondary"
        }`}
      >
        {busy ? t.billing.redirecting : label}
      </button>
      {error && (
        <p role="alert" className="text-[13px] text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * Retour de la page de paiement (?paiement=référence) : on demande au
 * serveur de relire le paiement chez GeniusPay, puis on rafraîchit la page.
 */
export function PaymentReturn({ reference, failed }: { reference: string; failed: boolean }) {
  const { t } = useI18n();
  const router = useRouter();
  const [status, setStatus] = useState<"checking" | "completed" | "pending" | "failed">("checking");
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    let cancelled = false;
    let attempt = 0;
    const check = async () => {
      attempt += 1;
      try {
        const response = await fetch("/api/billing/settle", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reference }),
        });
        const data = (await response.json().catch(() => null)) as { status?: string } | null;
        if (cancelled) return;
        if (data?.status === "completed") {
          setStatus("completed");
          router.refresh();
          return;
        }
        if (data?.status === "failed" || data?.status === "cancelled") {
          setStatus("failed");
          router.refresh();
          return;
        }
      } catch {
        // réseau : on réessaie
      }
      if (cancelled) return;
      // Le paiement peut mettre quelques secondes à être confirmé.
      if (attempt < 6) window.setTimeout(check, 3000);
      else setStatus(failed ? "failed" : "pending");
    };
    void check();
    return () => {
      cancelled = true;
    };
  }, [reference, failed, router]);

  const text =
    status === "checking"
      ? t.billing.checking
      : status === "completed"
        ? t.billing.paymentDone
        : status === "failed"
          ? t.billing.paymentFailed
          : t.billing.paymentPending;
  const tone =
    status === "completed"
      ? "border-success/30 bg-success/5"
      : status === "failed"
        ? "border-destructive/30 bg-destructive/5"
        : "border-border bg-card";
  return (
    <p role="status" className={`rounded-xl border px-4 py-3 text-sm ${tone}`}>
      {text}
    </p>
  );
}
