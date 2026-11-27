"use client";

import { useI18n } from "@/i18n/context";

/** Erreur imprévue dans l'espace patron : message clair et bouton pour réessayer, jamais une page blanche. */
export default function AppError({ reset }: { error: Error; reset: () => void }) {
  const { t } = useI18n();
  return (
    <div role="alert" className="mx-auto max-w-md space-y-4 rounded-2xl border border-border/70 bg-card p-6 text-center">
      <p className="text-sm font-semibold text-foreground">{t.common.error}</p>
      <button
        type="button"
        onClick={reset}
        className="inline-flex h-11 items-center justify-center rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground active:scale-[0.98]"
      >
        {t.common.retry}
      </button>
    </div>
  );
}
