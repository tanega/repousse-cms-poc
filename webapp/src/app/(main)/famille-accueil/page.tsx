"use client";

import Link from "next/link";

import { ArrowRight, Check, Clock, HousePlus } from "lucide-react";
import { toast } from "sonner";

import { HostFamilyForm } from "@/app/(main)/membres/[id]/settings/_components/host-family-form";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useCurrentUser } from "@/lib/auth/use-current-user";
import { useEngagementProfiles } from "@/lib/engagement/use-engagement-profiles";

const HOW_IT_WORKS = [
  "Vous faites la demande : votre lieu d'accueil, quelques conditions à cocher, et combien de plants vous pouvez garder.",
  "L'équipe de l'association la regarde et la valide.",
  "Vous indiquez ensuite dans « Mes nurseries » les plants que vous accueillez.",
];

/**
 * Becoming a host family used to sit in a settings tab. It is a role with its own
 * steps, so it gets its own page, reached from the menu, the home and the profile.
 */
export default function FamilleAccueilPage() {
  const { user } = useCurrentUser();
  const { statusOf, rejectionReasonOf, cancelRequest, deactivate, isPending } = useEngagementProfiles();

  if (!user) return null;
  const status = statusOf("Famille d'accueil");

  async function cancel() {
    try {
      await cancelRequest("Famille d'accueil");
      toast.success("Demande annulée.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec de l'annulation.");
    }
  }

  async function stepDown() {
    try {
      await deactivate("Famille d'accueil");
      toast.success("C'est noté : vous n'êtes plus famille d'accueil.");
    } catch (err) {
      // The API refuses while nurseries still hold plants.
      toast.error(err instanceof Error ? err.message : "Échec de la mise à jour.");
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div>
        <h1 className="font-semibold text-3xl">Famille d'accueil</h1>
        <p className="mt-2 text-lg text-muted-foreground">
          Une famille d'accueil garde chez elle de jeunes plants jusqu'à leur distribution : elle les arrose, les
          protège, puis les dépose à la Clé des Champs le moment venu.
        </p>
      </div>

      {status === "active" ? (
        <Card className="border-2 border-primary/60">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-xl">
              <Check className="size-5 text-primary" aria-hidden="true" />
              Vous êtes famille d'accueil. Merci !
            </CardTitle>
            <CardDescription>Ajoutez ou retirez les plants que vous gardez dans « Mes nurseries ».</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild size="lg">
              <Link href="/mes-nurseries">
                Mes nurseries
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <section aria-labelledby="comment" className="space-y-3">
          <h2 id="comment" className="font-semibold text-xl">
            Comment ça se passe
          </h2>
          <ol className="space-y-2">
            {HOW_IT_WORKS.map((step, index) => (
              <li key={step} className="flex gap-3">
                <span
                  className="flex size-8 shrink-0 items-center justify-center rounded-full border-2 border-muted-foreground/40 font-semibold text-muted-foreground"
                  aria-hidden="true"
                >
                  {index + 1}
                </span>
                <span className="pt-1">{step}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {status === "pending" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-xl">
              <Clock className="size-5 text-muted-foreground" aria-hidden="true" />
              Demande envoyée
            </CardTitle>
            <CardDescription>
              L'équipe de l'association va la valider. En attendant, vous pouvez encore compléter vos informations.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <HostFamilyForm />
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" disabled={isPending}>
                  Annuler ma demande
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Annuler votre demande ?</AlertDialogTitle>
                  <AlertDialogDescription>
                    L'équipe ne la recevra pas. Vous pourrez en refaire une plus tard.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Garder ma demande</AlertDialogCancel>
                  <AlertDialogAction onClick={cancel}>Annuler la demande</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </CardContent>
        </Card>
      )}

      {(status === null || status === "rejected") && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-xl">
              <HousePlus className="size-5 text-muted-foreground" aria-hidden="true" />
              {status === "rejected" ? "Refaire une demande" : "Faire ma demande"}
            </CardTitle>
            <CardDescription>
              {status === "rejected"
                ? `Votre demande précédente n'a pas été retenue${rejectionReasonOf("Famille d'accueil") ? ` : ${rejectionReasonOf("Famille d'accueil")}` : "."}`
                : "Ce formulaire ne se remplit qu'une fois. Vous indiquerez vos plants après la validation."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <HostFamilyForm mode="request" />
          </CardContent>
        </Card>
      )}

      {status === "active" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">Mes informations d'accueil</CardTitle>
            <CardDescription>Adresse, téléphone et place disponible, visibles par l'équipe.</CardDescription>
          </CardHeader>
          <CardContent>
            <HostFamilyForm />
          </CardContent>
        </Card>
      )}

      {status === "active" && (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="outline" disabled={isPending}>
              Ne plus être famille d'accueil
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Ne plus être famille d'accueil ?</AlertDialogTitle>
              <AlertDialogDescription>
                Videz ou archivez d'abord vos nurseries. Vous pourrez refaire une demande plus tard.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Rester famille d'accueil</AlertDialogCancel>
              <AlertDialogAction onClick={stepDown}>Confirmer</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}
