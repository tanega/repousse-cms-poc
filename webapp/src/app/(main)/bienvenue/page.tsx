import Image from "next/image";
import { redirect } from "next/navigation";

import { requireRole } from "@/lib/auth/require-role";
import { getCurrentUserServer } from "@/server/current-user";

import { WelcomeForm } from "./_components/welcome-form";

/**
 * First visit after the first code: ask the name before anything else, so
 * nobody stays "Membre de Repousse". /dashboard sends here while
 * `first_name` is empty; once it is set, this page steps aside.
 */
export default async function BienvenuePage() {
  const user = requireRole(await getCurrentUserServer(), "member");
  if (user.first_name?.trim()) redirect("/dashboard");

  return (
    <main className="flex min-h-dvh items-center justify-center bg-muted/40 p-4">
      <div className="w-full max-w-md space-y-6 rounded-2xl border bg-background p-6 shadow-sm sm:p-8">
        <div className="space-y-3">
          <Image src="/img/repousse-logo.webp" alt="Repousse" width={48} height={48} className="size-12" />
          <h1 className="font-semibold text-2xl">Bienvenue sur Baobab</h1>
          <p className="text-muted-foreground">
            Une seule question avant de commencer : comment vous appelez-vous ? C'est le nom que verront les bénévoles
            le jour de la distribution.
          </p>
        </div>
        <WelcomeForm />
      </div>
    </main>
  );
}
