"use client";

import { useI18n } from "@/i18n/context";

/** FR | EN : la langue active est marquée par un léger fond. */
export function LanguageToggle({ className = "" }: { className?: string }) {
  const { t, locale, setLocale } = useI18n();
  const button = (value: "fr" | "en", label: string, title: string) => (
    <button
      type="button"
      onClick={() => setLocale(value)}
      aria-pressed={locale === value}
      title={title}
      className={`inline-flex h-8 min-w-8 items-center justify-center rounded-md px-2 text-xs transition-colors ${
        locale === value
          ? "bg-secondary font-medium text-foreground"
          : "text-muted-foreground hover:text-foreground"
      }`}
    >
      {label}
    </button>
  );
  return (
    <div
      className={`inline-flex items-center rounded-lg border border-border p-0.5 ${className}`}
      role="group"
      aria-label={t.landing.languageLabel}
    >
      {button("fr", "FR", "Français")}
      {button("en", "EN", "English")}
    </div>
  );
}
