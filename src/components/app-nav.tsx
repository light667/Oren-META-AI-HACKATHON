"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ClipboardList,
  Coins,
  Home,
  Link2,
  Menu as MenuIcon,
  MessagesSquare,
  MoreHorizontal,
  Rocket,
  Store,
  Users,
  X,
} from "lucide-react";
import { SignOutButton } from "@/components/sign-out-button";
import { useI18n } from "@/i18n/context";

interface Props {
  isOwner: boolean;
}

function isActivePath(pathname: string, href: string) {
  return href === "/app" ? pathname === "/app" : pathname.startsWith(href);
}

/** Barre latérale : lignes calmes, la page active sur un léger fond. */
export function DesktopAppNav({ isOwner }: Props) {
  const pathname = usePathname();
  const { t } = useI18n();

  const links = [
    { href: "/app", label: t.nav.dashboard, icon: Home },
    { href: "/app/commandes", label: t.nav.orders, icon: ClipboardList },
    { href: "/app/conversations", label: t.nav.conversations, icon: MessagesSquare },
    { href: "/app/menu", label: t.nav.menu, icon: MenuIcon },
    { href: "/app/entreprise", label: t.nav.business, icon: Store },
    ...(isOwner ? [{ href: "/app/equipe", label: t.nav.team, icon: Users }] : []),
    ...(isOwner ? [{ href: "/app/mise-en-route", label: t.nav.setup, icon: Rocket }] : []),
    { href: "/app/lien", label: t.nav.linkQr, icon: Link2 },
    ...(isOwner ? [{ href: "/app/credits", label: t.nav.credits, icon: Coins }] : []),
  ];

  return (
    <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-4" aria-label={t.nav.mainLabel}>
      {links.map((link) => {
        const active = isActivePath(pathname, link.href);
        const Icon = link.icon;
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={`flex h-9 items-center gap-2.5 rounded-lg px-3 text-sm transition-colors ${
              active
                ? "bg-secondary font-medium text-foreground"
                : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden />
            <span className="truncate">{link.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

/**
 * Navigation mobile : 5 entrées au plus (Accueil, Commandes,
 * Conversations, Menu, Plus). « Plus » ouvre une feuille avec le reste.
 */
export function MobileBottomNav({ isOwner }: Props) {
  const pathname = usePathname();
  const { t } = useI18n();
  const [openSheet, setOpenSheet] = useState(false);

  const mainLinks = [
    { href: "/app", label: t.nav.dashboard, icon: Home },
    { href: "/app/commandes", label: t.nav.orders, icon: ClipboardList },
    { href: "/app/conversations", label: t.nav.conversations, icon: MessagesSquare },
    { href: "/app/menu", label: t.nav.menu, icon: MenuIcon },
  ];
  const moreLinks = [
    { href: "/app/entreprise", label: t.nav.business, icon: Store },
    ...(isOwner ? [{ href: "/app/equipe", label: t.nav.team, icon: Users }] : []),
    ...(isOwner ? [{ href: "/app/mise-en-route", label: t.nav.setup, icon: Rocket }] : []),
    { href: "/app/lien", label: t.nav.linkQr, icon: Link2 },
    ...(isOwner ? [{ href: "/app/credits", label: t.nav.credits, icon: Coins }] : []),
  ];
  const moreActive = moreLinks.some((l) => pathname.startsWith(l.href));
  const tab = (active: boolean) =>
    `flex min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[11px] transition-colors ${
      active ? "font-medium text-foreground" : "text-muted-foreground"
    }`;

  return (
    <>
      <nav
        className="fixed inset-x-0 bottom-0 z-40 flex h-16 items-stretch border-t border-border bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
        aria-label={t.nav.mainLabel}
      >
        {mainLinks.map((link) => {
          const active = isActivePath(pathname, link.href);
          const Icon = link.icon;
          return (
            <Link key={link.href} href={link.href} aria-current={active ? "page" : undefined} className={tab(active)}>
              <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden />
              <span className="max-w-full truncate px-1">{link.label}</span>
            </Link>
          );
        })}
        <button type="button" onClick={() => setOpenSheet(true)} className={tab(moreActive)}>
          <MoreHorizontal className="h-5 w-5" strokeWidth={1.75} aria-hidden />
          <span>{t.nav.more}</span>
        </button>
      </nav>

      {openSheet && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/40 md:hidden"
          onClick={() => setOpenSheet(false)}
        >
          <div
            role="dialog"
            aria-label={t.nav.moreTitle}
            className="animate-oren-rise w-full rounded-t-2xl border-t border-border bg-background p-4 pb-[max(16px,env(safe-area-inset-bottom))]"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2">
              <h2 className="text-base font-medium">{t.nav.moreTitle}</h2>
              <button
                type="button"
                onClick={() => setOpenSheet(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                aria-label={t.nav.close}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-0.5">
              {moreLinks.map((link) => {
                const active = pathname.startsWith(link.href);
                const Icon = link.icon;
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setOpenSheet(false)}
                    aria-current={active ? "page" : undefined}
                    className={`flex h-12 items-center gap-3 rounded-lg px-3 text-[15px] transition-colors ${
                      active ? "bg-secondary font-medium" : "hover:bg-secondary/60"
                    }`}
                  >
                    <Icon className="h-5 w-5 shrink-0 text-muted-foreground" strokeWidth={1.75} aria-hidden />
                    <span>{link.label}</span>
                  </Link>
                );
              })}
            </div>
            <div className="mt-2 border-t border-border pt-2">
              <SignOutButton />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
