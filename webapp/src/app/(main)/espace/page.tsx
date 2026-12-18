"use client";

import { useEffect, useRef, useState } from "react";

import Link from "next/link";

import { useForm } from "@tanstack/react-form";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  ClipboardCheck,
  ExternalLink,
  HousePlus,
  MapPin,
  Settings,
  Sprout,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import * as z from "zod";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { checkMyMembership, updateCurrentUser } from "@/lib/api/me";
import { fetchPublicEvents, fetchPublicSlots } from "@/lib/api/distributions";
import { fetchProjects } from "@/lib/api/projects";
import { fetchMyReservation } from "@/lib/api/reservations";
import { useCurrentUser } from "@/lib/auth/use-current-user";
import { cn } from "@/lib/utils";
import { useCurrentUserStore } from "@/stores/current-user/current-user-store";
import { type DistributionEvent, type DistributionSlot, formatSlotTime } from "@/types/distribution";
import type { Project } from "@/types/project";
import type { Reservation } from "@/types/reservation";

const HELLOASSO_URL = "https://www.helloasso.com/associations/repousse";
const STEP_COUNT = 4;

const nameSchema = z.object({
  first_name: z.string().trim().min(1, "Indiquez votre prénom"),
  last_name: z.string().trim().min(1, "Indiquez votre nom"),
});

const dayFormatter = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });

interface Visit {
  event: DistributionEvent;
  reservation: Reservation;
  slot: DistributionSlot | null;
}

/** The member's bookings on distributions still open, soonest first. */
async function loadVisits(events: DistributionEvent[]): Promise<Visit[]> {
  const visits = await Promise.all(
    events.map(async (event) => {
      const reservation = await fetchMyReservation(event.id).catch(() => null);
      if (!reservation || (reservation.status !== "confirmed" && reservation.status !== "validated")) return null;
      const slots = await fetchPublicSlots(event.id).catch(() => []);
      return { event, reservation, slot: slots.find((s) => s.id === reservation.slot_id) ?? null };
    }),
  );
  return visits
    .filter((visit): visit is Visit => visit !== null)
    .sort((a, b) => (a.slot?.date ?? "").localeCompare(b.slot?.date ?? ""));
}

function slotDay(slot: DistributionSlot) {
  const day = dayFormatter.format(new Date(`${slot.date}T00:00:00`));
  return day.charAt(0).toUpperCase() + day.slice(1);
}

export default function EspacePage() {
  const { user } = useCurrentUser();
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [openEvents, setOpenEvents] = useState<DistributionEvent[] | null>(null);
  const [visits, setVisits] = useState<Visit[]>([]);
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;

    fetchProjects()
      .then((list) => !cancelled && setProjects(list))
      .catch(() => !cancelled && setProjects([]));

    void fetchPublicEvents()
      .catch(() => [] as DistributionEvent[])
      .then(async (events) => {
        const open = events.filter((event) => event.status === "published");
        if (cancelled) return;
        setOpenEvents(open);
        const loaded = await loadVisits(open);
        if (!cancelled) setVisits(loaded);
      });

    return () => {
      cancelled = true;
    };
  }, [userId]);

  if (!user) return null;
  const loading = projects === null || openEvents === null;

  const ownProjects = (projects ?? []).filter((project) => !project.archived_at && project.owner_id === user.id);
  // The client's order: who you are, then membership, project and booking.
  const profileDone = Boolean(user.first_name?.trim() && user.last_name?.trim());
  const adhered = user.adhesion_active;
  const hasProject = ownProjects.length > 0;
  const reserved = visits.length > 0;
  const doneCount = [profileDone, adhered, hasProject, reserved].filter(Boolean).length;
  const nextVisit = visits.find((visit) => visit.reservation.status === "confirmed");
  const hostFamily = user.profiles.find((profile) => profile.profile_type === "host_family");
  const canAskHostFamily = !hostFamily || hostFamily.status === "rejected";
  const reservableEvent = openEvents && openEvents.length === 1 ? openEvents[0] : null;
  let waitingFor: string | null = null;
  // Booking only waits for membership and a project (the name is asked, not required).
  if (!adhered || !hasProject) waitingFor = "Possible dès que l'adhésion et le projet sont faits (étapes 2 et 3).";
  else if (openEvents?.length === 0)
    waitingFor = "Aucune distribution n'est ouverte pour l'instant. Les prochaines dates apparaîtront ici.";

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div>
        <h1 className="font-semibold text-3xl">{user.first_name ? `Bonjour ${user.first_name}` : "Bonjour"}</h1>
        <p className="mt-1 text-muted-foreground">Voici où vous en êtes, et ce qu'il reste à faire.</p>
      </div>

      {nextVisit && <NextVisitCard visit={nextVisit} />}

      <section aria-labelledby="etapes" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 id="etapes" className="font-semibold text-xl">
            Pour récupérer des arbres
          </h2>
          <p className={cn("text-muted-foreground", loading && "invisible")}>
            {doneCount === STEP_COUNT
              ? "Tout est fait"
              : `${doneCount} étape${doneCount > 1 ? "s" : ""} sur ${STEP_COUNT}`}
          </p>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
          <div
            className="h-full rounded-full bg-primary transition-all"
            style={{ width: `${(doneCount / STEP_COUNT) * 100}%` }}
          />
        </div>
        {!adhered && (
          <p>
            Créer votre compte Baobab ne coûte rien. Pour réserver des arbres, il faut adhérer à Repousse pour l'année :
            l'adhésion est payante, et vous en choisissez le montant.
          </p>
        )}

        {loading ? (
          <p className="text-muted-foreground">Chargement de vos étapes…</p>
        ) : (
          <ol className="space-y-3">
            <Step
              number={1}
              done={profileDone}
              title="Compléter votre profil"
              doneText={`Vous êtes inscrit·e au nom de ${user.first_name} ${user.last_name}.`}
            >
              <p className="text-muted-foreground">
                Votre prénom et votre nom, pour que l'équipe sache qui vient chercher les arbres.
              </p>
              <NameStepForm firstName={user.first_name ?? ""} lastName={user.last_name ?? ""} />
            </Step>

            <Step
              number={2}
              done={adhered}
              title="Adhérer à Repousse"
              doneText={`Adhésion ${user.membership_year ?? new Date().getFullYear()} reçue. Merci !`}
            >
              <p className="text-muted-foreground">
                Sur HelloAsso, avec la même adresse e-mail que sur Baobab ({user.email}). Pour les particuliers, le
                montant est libre. Cette étape se cochera dès que l'association aura reçu votre adhésion.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button asChild size="lg">
                  <a href={HELLOASSO_URL} target="_blank" rel="noreferrer">
                    Adhérer sur HelloAsso
                    <ExternalLink aria-hidden="true" />
                    <span className="sr-only">(nouvel onglet)</span>
                  </a>
                </Button>
                <MembershipCheck email={user.email} />
              </div>
            </Step>

            <Step
              number={3}
              done={hasProject}
              title="Décrire votre projet de plantation"
              doneText={
                ownProjects.length > 1
                  ? `${ownProjects.length} projets enregistrés.`
                  : `Projet « ${ownProjects[0]?.name ?? ""} » enregistré.`
              }
            >
              <p className="text-muted-foreground">
                Où allez-vous planter vos arbres ? En décrivant votre projet, vous devenez adoptant·e.
              </p>
              <Button asChild size="lg" className="mt-3">
                <Link href="/mes-projets">
                  Décrire mon projet
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
            </Step>

            <Step
              number={4}
              done={reserved}
              title="Réserver vos arbres à une distribution"
              doneText="Réservation faite."
            >
              {waitingFor && <p className="text-muted-foreground">{waitingFor}</p>}
              {!waitingFor && (
                <>
                  <p className="text-muted-foreground">Choisissez un créneau, puis vos plants.</p>
                  <Button asChild size="lg" className="mt-3">
                    <Link href={reservableEvent ? `/distributions/${reservableEvent.slug}` : "/distributions"}>
                      {reservableEvent ? "Réserver mes arbres" : "Voir les distributions"}
                      <ArrowRight aria-hidden="true" />
                    </Link>
                  </Button>
                </>
              )}
            </Step>
          </ol>
        )}
      </section>

      {(hostFamily || user.handover_volunteer) && (
        <section aria-labelledby="roles" className="space-y-3">
          <h2 id="roles" className="font-semibold text-xl">
            Vos autres rôles
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {hostFamily?.status === "active" && (
              <RoleLink
                href="/mes-nurseries"
                icon={<Sprout aria-hidden="true" />}
                title="Mes nurseries"
                text="Les plants que vous accueillez."
              />
            )}
            {hostFamily?.status === "pending" && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Famille d'accueil</CardTitle>
                  <CardDescription>Votre demande est en cours de validation par l'équipe.</CardDescription>
                </CardHeader>
              </Card>
            )}
            {user.handover_volunteer && (
              <RoleLink
                href="/remise"
                icon={<ClipboardCheck aria-hidden="true" />}
                title="Remise du jour"
                text="Le jour de la distribution, cochez ce que chacun emporte."
              />
            )}
          </div>
        </section>
      )}

      <nav aria-label="Raccourcis" className="grid gap-3 sm:grid-cols-2">
        <RoleLink href="/membres/me" icon={<UserRound aria-hidden="true" />} title="Mon profil" />
        <RoleLink href="/membres/me/settings" icon={<Settings aria-hidden="true" />} title="Paramètres" />
        {canAskHostFamily && (
          <RoleLink
            href="/famille-accueil"
            icon={<HousePlus aria-hidden="true" />}
            title="Devenir famille d'accueil"
            text="Garder de jeunes plants chez vous."
          />
        )}
        <RoleLink
          href="/academie"
          icon={<BookOpen aria-hidden="true" />}
          title="Pour vous aider"
          text="Le guide, le tutoriel et l'encyclopédie."
        />
      </nav>
    </div>
  );
}

function Step({
  number,
  done,
  title,
  doneText,
  children,
}: {
  number: number;
  done: boolean;
  title: string;
  doneText: string;
  children: React.ReactNode;
}) {
  const doneRef = useRef<HTMLParagraphElement>(null);
  const wasDone = useRef(done);
  useEffect(() => {
    // The form that had the keyboard focus just went away: keep it on this step.
    if (done && !wasDone.current && document.activeElement === document.body) doneRef.current?.focus();
    wasDone.current = done;
  }, [done]);

  return (
    <li className={cn("flex gap-4 rounded-xl border p-4 sm:p-5", done ? "bg-muted/40" : "bg-card")}>
      <span
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-full font-semibold text-base",
          done ? "bg-primary text-primary-foreground" : "border-2 border-muted-foreground/40 text-muted-foreground",
        )}
        aria-hidden="true"
      >
        {done ? <Check className="size-5" /> : number}
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <h3 className="font-semibold text-lg leading-snug">
          {title}
          <span className="sr-only">{done ? " : fait" : " : à faire"}</span>
        </h3>
        {done ? (
          <p ref={doneRef} tabIndex={-1} className="text-muted-foreground outline-none">
            {doneText}
          </p>
        ) : (
          children
        )}
      </div>
    </li>
  );
}

/**
 * Members who paid before creating their account, or a moment ago, used to
 * wait for the next sync. They can ask Baobab to look on HelloAsso now, and
 * are told which address it looked for when nothing turns up.
 */
function MembershipCheck({ email }: { email: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function check() {
    setBusy(true);
    setMessage(null);
    try {
      const { user, error } = await checkMyMembership();
      useCurrentUserStore.getState().setUser(user);
      if (user.adhesion_active) {
        toast.success("Adhésion trouvée. Merci !");
      } else {
        setMessage(
          error ??
            `Pas d'adhésion ${new Date().getFullYear()} trouvée sur HelloAsso pour ${email}. Si vous venez de payer, réessayez dans quelques minutes. Si vous avez adhéré avec une autre adresse e-mail, écrivez à l'association en la donnant.`,
        );
      }
    } catch {
      setMessage("La vérification n'a pas abouti. Réessayez dans un moment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button type="button" size="lg" variant="outline" disabled={busy} onClick={check}>
        {busy ? "Vérification…" : "J'ai déjà adhéré : vérifier"}
      </Button>
      {message && (
        <p role="status" className="w-full text-sm">
          {message}
        </p>
      )}
    </>
  );
}

/** Step 1 inline: two fields beat sending Mireille to a settings page and back. */
function NameStepForm({ firstName, lastName }: { firstName: string; lastName: string }) {
  const form = useForm({
    defaultValues: { first_name: firstName, last_name: lastName },
    validators: { onChange: nameSchema },
    onSubmit: async ({ value }) => {
      try {
        const updated = await updateCurrentUser({
          first_name: value.first_name.trim(),
          last_name: value.last_name.trim(),
        });
        useCurrentUserStore.getState().setUser(updated);
        toast.success("Merci, c'est enregistré.");
      } catch {
        toast.error("Échec de l'enregistrement. Réessayez.");
      }
    },
  });

  return (
    <form
      className="mt-3 space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        form.handleSubmit();
      }}
    >
      <FieldGroup className="grid gap-4 sm:grid-cols-2">
        <form.Field name="first_name">
          {(field) => {
            const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;
            return (
              <Field data-invalid={isInvalid}>
                <FieldLabel htmlFor="etape-prenom">Prénom</FieldLabel>
                <Input
                  id="etape-prenom"
                  name={field.name}
                  autoComplete="given-name"
                  value={field.state.value}
                  aria-invalid={isInvalid}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                />
                {isInvalid && <FieldError errors={field.state.meta.errors} />}
              </Field>
            );
          }}
        </form.Field>
        <form.Field name="last_name">
          {(field) => {
            const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;
            return (
              <Field data-invalid={isInvalid}>
                <FieldLabel htmlFor="etape-nom">Nom</FieldLabel>
                <Input
                  id="etape-nom"
                  name={field.name}
                  autoComplete="family-name"
                  value={field.state.value}
                  aria-invalid={isInvalid}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                />
                {isInvalid && <FieldError errors={field.state.meta.errors} />}
              </Field>
            );
          }}
        </form.Field>
      </FieldGroup>
      <form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting] as const}>
        {([canSubmit, isSubmitting]) => (
          <Button type="submit" size="lg" disabled={!canSubmit || isSubmitting}>
            {isSubmitting ? "Enregistrement…" : "Enregistrer"}
          </Button>
        )}
      </form.Subscribe>
    </form>
  );
}

function NextVisitCard({ visit }: { visit: Visit }) {
  const plants = visit.reservation.items.reduce((sum, item) => sum + item.reserved_qty, 0);
  return (
    <Card className="border-2 border-primary/60">
      <CardHeader>
        <CardDescription className="font-semibold text-foreground">Ma prochaine distribution</CardDescription>
        <CardTitle className="text-xl">
          {visit.slot
            ? `${slotDay(visit.slot)}, de ${formatSlotTime(visit.slot.start_time)} à ${formatSlotTime(visit.slot.end_time)}`
            : visit.event.title}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {visit.slot && (
          <p className="flex items-start gap-2">
            <MapPin className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span>
              {visit.slot.location_name}
              {visit.slot.address ? `, ${visit.slot.address}` : ""}
            </span>
          </p>
        )}
        <p className="flex items-start gap-2">
          <CalendarDays className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span>
            {plants} plant{plants > 1 ? "s" : ""} réservé{plants > 1 ? "s" : ""} · {visit.event.title}
          </span>
        </p>
        <Button asChild variant="outline" size="lg">
          <Link href={`/distributions/${visit.event.slug}`}>Voir ma réservation</Link>
        </Button>
      </CardContent>
    </Card>
  );
}

function RoleLink({ href, icon, title, text }: { href: string; icon: React.ReactNode; title: string; text?: string }) {
  return (
    <Link
      href={href}
      className="flex min-h-14 items-center gap-3 rounded-xl border bg-card p-4 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-5 [&_svg]:shrink-0 [&_svg]:text-muted-foreground"
    >
      {icon}
      <span className="min-w-0">
        <span className="block font-semibold">{title}</span>
        {text && <span className="block text-muted-foreground text-sm">{text}</span>}
      </span>
    </Link>
  );
}
