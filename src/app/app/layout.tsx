import Link from "next/link";
import { redirect } from "next/navigation";
import { LogoMark } from "@/components/logo";
import { SignOutButton } from "@/components/sign-out-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { LanguageToggle } from "@/components/language-toggle";
import { DesktopAppNav, MobileBottomNav } from "@/components/app-nav";
import { CreditBanner, CreditChip, loadWallet } from "@/components/credit-balance";
import { fr } from "@/i18n/fr";
import { getStaffContext } from "@/lib/server-context";
import { isSupabaseConfigured } from "@/lib/supabase/server";

export const instant = false;

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  if (!isSupabaseConfigured) {
    return (
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-10">
        <p className="text-sm text-muted-foreground">{fr.auth.notConfigured}</p>
      </main>
    );
  }

  const ctx = await getStaffContext();
  if (!ctx) redirect("/bienvenue");

  const isOwner = ctx.role === "owner";
  const wallet = await loadWallet(ctx.businessId);

  const role = isOwner ? fr.shell.roleOwner : fr.shell.roleStaff;

  return (
    <div className="flex min-h-full flex-1 bg-background text-foreground antialiased">
      {/* Barre latérale (ordinateur) : papier, Oren, le commerce, la navigation */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-border md:flex">
        <div className="px-4 pb-2 pt-4">
          <Link
            href="/"
            aria-label={fr.nav.home}
            className="inline-flex items-center gap-2 text-[17px] font-medium tracking-tight"
          >
            <LogoMark colored className="h-7 w-7" />
            <span>{fr.app.title}</span>
          </Link>
          <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{ctx.business.name}</p>
              <p className="text-xs text-muted-foreground">{role}</p>
            </div>
            <CreditChip wallet={wallet} />
          </div>
        </div>

        <DesktopAppNav isOwner={isOwner} />

        <div className="space-y-1 border-t border-border p-3">
          <div className="flex items-center justify-between px-1 pb-1">
            <LanguageToggle />
            <ThemeToggle />
          </div>
          <SignOutButton />
        </div>
      </aside>

      {/* Contenu */}
      <div className="flex min-w-0 flex-1 flex-col pb-20 md:pb-0">
        {/* En-tête mobile : Oren, le commerce, les crédits, les réglages */}
        <header className="sticky top-0 z-30 border-b border-border bg-background md:hidden">
          <div className="flex h-14 items-center justify-between gap-2 px-4">
            <Link href="/" aria-label={fr.nav.home} className="inline-flex min-w-0 items-center gap-2">
              <LogoMark colored className="h-7 w-7" />
              <span className="truncate text-[15px] font-medium">{ctx.business.name}</span>
            </Link>
            <div className="flex shrink-0 items-center gap-1">
              <CreditChip wallet={wallet} />
              <LanguageToggle />
              <ThemeToggle />
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 md:py-8">
          <CreditBanner wallet={wallet} />
          {children}
        </main>
      </div>

      <MobileBottomNav isOwner={isOwner} />
    </div>
  );
}
