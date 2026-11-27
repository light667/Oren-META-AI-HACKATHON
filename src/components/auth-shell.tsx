import Link from "next/link";
import { LogoMark } from "@/components/logo";
import { LanguageToggle } from "@/components/language-toggle";
import { ThemeToggle } from "@/components/theme-toggle";
import { fr } from "@/i18n/fr";

const YEAR = new Date().getFullYear();

/**
 * Cadre commun des pages connexion, inscription et bienvenue, aligné sur la
 * vitrine : papier, Oren en logo, langue et thème en haut, une seule carte.
 */
export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="flex h-14 items-center justify-between border-b border-border px-4 sm:px-6">
        <Link
          href="/"
          aria-label={fr.nav.home}
          className="inline-flex items-center gap-2 text-[17px] font-medium tracking-tight"
        >
          <LogoMark colored className="h-7 w-7" />
          <span>{fr.app.title}</span>
        </Link>
        <div className="flex items-center gap-1">
          <LanguageToggle />
          <ThemeToggle />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10">
        {children}
      </main>
      <footer className="px-4 py-6 text-center text-[13px] text-muted-foreground">
        © {YEAR} {fr.app.title} · {fr.app.tagline}
      </footer>
    </div>
  );
}
