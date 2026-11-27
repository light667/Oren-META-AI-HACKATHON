"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/context";
import { signOut as firebaseSignOut } from "firebase/auth";
import { getFirebaseAuth, isFirebaseConfigured } from "@/lib/firebase/client";
import { LogOut } from "lucide-react";

export function SignOutButton() {
  const router = useRouter();
  const { t } = useI18n();

  async function signOut() {
    try {
      await Promise.allSettled([
        fetch("/api/auth/session", { method: "DELETE" }),
        isFirebaseConfigured ? firebaseSignOut(getFirebaseAuth()) : Promise.resolve(),
      ]);
    } finally {
      router.push("/connexion");
      router.refresh();
    }
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={signOut}
      className="h-9 w-full justify-start rounded-lg px-3 text-sm font-normal text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
    >
      <LogOut className="mr-2 h-3.5 w-3.5" />
      <span>{t.auth.signOut}</span>
    </Button>
  );
}
