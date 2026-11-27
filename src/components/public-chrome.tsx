"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { Moon, Sun } from "lucide-react";
import { LogoMark } from "@/components/logo";
import { useI18n } from "@/i18n/context";

// Année du pied de page, figée au chargement du module (pas de valeur
// instable pendant le rendu, cf. Next.js cacheComponents).
const YEAR = new Date().getFullYear();

// Numéro WhatsApp de contact (chiffres, format wa.me). Absent : lien masqué.
const CONTACT_WHATSAPP = (process.env.NEXT_PUBLIC_CONTACT_WHATSAPP ?? "").replace(/\D/g, "");

function Wordmark() {
  const { t } = useI18n();
  return (
    <>
      <LogoMark colored className="h-7 w-7" />
      <span className="ln-wordmark">{t.app.title}</span>
    </>
  );
}

/** FR | EN : la langue active est marquée. */
function LanguageSwitch() {
  const { t, locale, setLocale } = useI18n();
  return (
    <span className="ln-switch" role="group" aria-label={t.landing.languageLabel}>
      <button
        type="button"
        className="ln-toggle"
        aria-pressed={locale === "fr"}
        onClick={() => setLocale("fr")}
        title="Français"
      >
        FR
      </button>
      <button
        type="button"
        className="ln-toggle"
        aria-pressed={locale === "en"}
        onClick={() => setLocale("en")}
        title="English"
      >
        EN
      </button>
    </span>
  );
}

/**
 * En-tête fixe de la vitrine : le nom, deux liens discrets, la langue et
 * le thème (toujours visibles, même sur téléphone), un seul bouton.
 */
export function PublicHeader() {
  const { t } = useI18n();

  return (
    <header className="ln-chrome">
      <Link href="/" className="ln-mark" aria-label={t.nav.home}>
        <Wordmark />
      </Link>
      <nav className="ln-nav" aria-label={t.nav.home}>
        <Link className="ln-link ln-hide-sm" href="/#tarifs">
          {t.landing.pricingLink}
        </Link>
        <Link className="ln-link ln-hide-sm" href="/#questions">
          {t.landing.questionsLink}
        </Link>
        <Link className="ln-link ln-hide-sm" href="/connexion">
          {t.landing.loginLink}
        </Link>
        <span className="ln-settings">
          <LanguageSwitch />
          <ThemeButton />
        </span>
        <Link className="ln-pill" href="/inscription">
          {t.landing.createAgent}
        </Link>
      </nav>
    </header>
  );
}

/** Thème courant = classe « dark » sur <html> (posée avant rendu par le layout). */
function subscribeTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}

function ThemeButton() {
  const { t } = useI18n();
  const isDark = useSyncExternalStore(
    subscribeTheme,
    () => document.documentElement.classList.contains("dark"),
    () => false,
  );

  function toggle() {
    const next = !isDark;
    document.documentElement.classList.toggle("dark", next);
    try {
      window.localStorage.setItem("oren-theme", next ? "dark" : "light");
    } catch {
      // stockage indisponible : le thème vaut pour cette page seulement
    }
  }

  const label = isDark ? t.app.themeToLight : t.app.themeToDark;
  return (
    <button type="button" className="ln-toggle" onClick={toggle} aria-label={label} title={label}>
      {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}

/** Pied de page de la vitrine : une ligne. */
export function PublicFooter() {
  const { t } = useI18n();

  return (
    <footer className="ln-foot">
      <div className="ln-foot-group">
        <Link href="/" className="ln-mark" aria-label={t.nav.home}>
          <Wordmark />
        </Link>
        <span>{t.landing.footerPlace}</span>
        <span>
          © {YEAR} {t.app.title}. {t.landing.copyright}
        </span>
      </div>
      <div className="ln-foot-group">
        <Link className="ln-link" href="/connexion">
          {t.landing.loginLink}
        </Link>
        {CONTACT_WHATSAPP && (
          <a
            className="ln-link"
            href={`https://wa.me/${CONTACT_WHATSAPP}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t.landing.footerContact}
          </a>
        )}
      </div>
    </footer>
  );
}
