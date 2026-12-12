"use client";

import { useEffect, useMemo, useState } from "react";

import Link from "next/link";
import { notFound } from "next/navigation";

import { useLiveQuery } from "@tanstack/react-db";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  ExternalLink,
  Mail,
  MapPin,
  Minus,
  Plus,
  Sprout,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";

import { type GuestIdentity, GuestIdentityStep } from "@/components/guest-account/guest-identity-step";
import { StepperHeader, type StepperStep } from "@/components/guest-account/stepper-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Separator } from "@/components/ui/separator";
import {
  cancelReservation,
  createReservation,
  fetchMyReservation,
  fetchMyWaitlistEntries,
  joinWaitlist,
} from "@/lib/api/reservations";
import { fetchPublicTaxa } from "@/lib/api/taxa";
import { useCurrentUser } from "@/lib/auth/use-current-user";
import { useHankoSession } from "@/lib/auth/use-hanko-session";
import { floriscopeUrl } from "@/lib/floriscope";
import { cn } from "@/lib/utils";
import { type DistributionSlot, EVENT_STATUS_COLORS, EVENT_STATUS_LABELS, formatSlotTime } from "@/types/distribution";
import type { Reservation } from "@/types/reservation";
import type { Taxon } from "@/types/taxon";

import { projectCollection } from "../../admin/projets-plantation/_components/project-collection";
import {
  createPublicSlotCollection,
  createPublicStockCollection,
  distributionEventCollection,
  queryClient,
} from "./collection";
import { ProjectSelectOrCreate } from "./project-select-or-create";

type GuestStep = "identite" | "confirmation" | "projet" | "reservation";

/** The reservation itself, for members and guests alike: one decision per screen. */
type ReserveStep = "creneau" | "plants" | "verifier";

const RESERVE_STEPS: { id: ReserveStep; title: string }[] = [
  { id: "creneau", title: "Choisissez votre créneau" },
  { id: "plants", title: "Choisissez vos plants" },
  { id: "verifier", title: "Vérifiez et confirmez" },
];

const STEPPER_STEPS: StepperStep[] = [
  { id: "identite", label: "Coordonnées", description: "E-mail et compte", icon: <UserRound className="size-4" /> },
  { id: "projet", label: "Projet", description: "Sélection ou création", icon: <Sprout className="size-4" /> },
  {
    id: "reservation",
    label: "Réservation",
    description: "Créneau et quantités",
    icon: <CalendarDays className="size-4" />,
  },
];

const HELLOASSO_URL = "https://www.helloasso.com/associations/repousse";

const dateFormatter = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

const CANCEL_DEADLINE_HOURS = 48;

function canCancelSlot(date: string, startTime: string, now: Date = new Date()): boolean {
  const slotStart = new Date(`${date}T${startTime}`);
  const deadline = new Date(slotStart.getTime() - CANCEL_DEADLINE_HOURS * 60 * 60 * 1000);
  return now < deadline;
}

/** "Samedi 19 décembre 2026": capitalised here, CSS ::first-letter skips inline text. */
function slotDay(slot: Pick<DistributionSlot, "date">) {
  const day = dateFormatter.format(new Date(`${slot.date}T00:00:00`));
  return day.charAt(0).toUpperCase() + day.slice(1);
}

export function DistributionMemberView({ slug }: { slug: string }) {
  const { data: events, isLoading: eventsLoading } = useLiveQuery(distributionEventCollection);
  const [taxa, setTaxa] = useState<Taxon[]>([]);
  useEffect(() => {
    void fetchPublicTaxa().then(setTaxa);
  }, []);
  const { data: projects } = useLiveQuery(projectCollection);

  const event = (events ?? []).find((e) => e.slug === slug && e.status !== "draft");

  const eventId = event?.id ?? "";
  // No collection until the event is known: an empty id would request /distributions//slots,
  // which the API reads as the event "slots" and rejects (400, retried three times).
  const slotCollection = useMemo(() => (eventId ? createPublicSlotCollection(eventId) : null), [eventId]);
  const stockCollection = useMemo(() => (eventId ? createPublicStockCollection(eventId) : null), [eventId]);
  const { data: slots } = useLiveQuery(() => slotCollection, [slotCollection]);
  const { data: stocks } = useLiveQuery(() => stockCollection, [stockCollection]);

  const { isAuthenticated } = useHankoSession();
  const [justAuthenticated, setJustAuthenticated] = useState(false);
  const { user } = useCurrentUser();
  const authed = isAuthenticated === true || justAuthenticated;
  const ownProjects = useMemo(
    () => (user ? (projects ?? []).filter((project) => !project.archived_at && project.owner_id === user.id) : []),
    [projects, user],
  );
  const membershipBlocksReserve = Boolean(authed && user && !user.adhesion_active);
  const projectBlocksReserve = Boolean(authed && user && projects && ownProjects.length === 0);
  // Guests go through identité → projet first; then everyone books in the
  // same three screens (créneau → plants → vérifier).
  const showWizard = isAuthenticated === false && !justAuthenticated;

  const [step, setStep] = useState<GuestStep>("reservation");
  const [reserveStep, setReserveStep] = useState<ReserveStep>("creneau");
  const [guestIdentity, setGuestIdentity] = useState<GuestIdentity | null>(null);
  const [slotId, setSlotId] = useState("");
  const [projectId, setProjectId] = useState("");
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState(false);

  const [reservation, setReservation] = useState<Reservation | null | undefined>(undefined);
  const [waitlistTaxonIds, setWaitlistTaxonIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (isAuthenticated === false) setStep("identite");
  }, [isAuthenticated]);

  // Most members have a single project: pick it for them.
  useEffect(() => {
    if (!showWizard && !projectId && ownProjects.length === 1) setProjectId(ownProjects[0].id);
  }, [showWizard, projectId, ownProjects]);

  useEffect(() => {
    if (!authed || !eventId) return;
    void fetchMyReservation(eventId).then(setReservation);
    void fetchMyWaitlistEntries(eventId).then((entries) =>
      setWaitlistTaxonIds(new Set(entries.map((e) => e.taxon_id))),
    );
  }, [authed, eventId]);

  function handleIdentityReady(identity: GuestIdentity) {
    setGuestIdentity(identity);
    if (identity.viaLogin) {
      setJustAuthenticated(true);
      setProjectId("");
      setStep("projet");
    } else {
      // Brand-new guest account: no real session exists yet (an activation
      // e-mail was just sent). Authenticated calls (project, reservation,
      // waitlist) would 401 until they log in — mirrors the same
      // "check your e-mail" confirmation used by the public project form.
      setStep("confirmation");
    }
  }

  function taxonLabel(taxonId: string) {
    return (taxa ?? []).find((t) => t.id === taxonId)?.common_name ?? "Plant";
  }

  function taxonName(taxonId: string) {
    const taxon = (taxa ?? []).find((t) => t.id === taxonId);
    const href = floriscopeUrl(taxon?.scientific_name);
    return (
      <span>
        {taxon?.common_name ?? taxonId}
        {href ? (
          <>
            {" · "}
            <a className="underline" href={href} target="_blank" rel="noreferrer">
              Floriscope
            </a>
          </>
        ) : null}
      </span>
    );
  }

  function projectName(id: string) {
    return (projects ?? []).find((p) => p.id === id)?.name ?? id;
  }

  function availableQty(stock: { quantity: number | null; quantity_unknown: boolean; reserved_quantity: number }) {
    if (stock.quantity_unknown) return null;
    return Math.max(0, (stock.quantity ?? 0) - stock.reserved_quantity);
  }

  function setQuantity(stockId: string, value: number, max: number | null) {
    const clamped = max === null ? Math.max(0, value) : Math.min(Math.max(0, value), max);
    setQuantities((prev) => ({ ...prev, [stockId]: clamped }));
  }

  if (eventsLoading) return null;
  if (!event) notFound();

  const isClosed = event.status === "closed";
  const isActive = reservation && (reservation.status === "confirmed" || reservation.status === "validated");
  const reservedSlot = reservation ? (slots ?? []).find((s) => s.id === reservation.slot_id) : null;
  const canCancelActive = reservedSlot ? canCancelSlot(reservedSlot.date, reservedSlot.start_time) : true;
  const chosenSlot = (slots ?? []).find((s) => s.id === slotId) ?? null;

  const selectedLines = Object.entries(quantities).filter(([, qty]) => qty > 0);
  const totalPlants = selectedLines.reduce((sum, [, qty]) => sum + qty, 0);
  const blocked = membershipBlocksReserve || projectBlocksReserve;
  const canReserve = !isClosed && !!slotId && !!projectId && selectedLines.length > 0 && !submitting && !blocked;
  const showReservation = !isActive && !isClosed && reservation?.status !== "cancelled";
  const reserveIndex = RESERVE_STEPS.findIndex((s) => s.id === reserveStep);

  async function handleReserve() {
    if (!canReserve) return;
    setSubmitting(true);
    try {
      const items = selectedLines.map(([stockId, qty]) => {
        const stock = (stocks ?? []).find((s) => s.id === stockId);
        return { stock_id: stockId, qty, taxon_id: stock?.taxon_id ?? "" };
      });
      await createReservation(eventId, { slot_id: slotId, project_id: projectId, items });
      toast.success("Vos repousses ont bien été réservées.");
      setReservation(await fetchMyReservation(eventId));
      await queryClient.invalidateQueries({ queryKey: ["public-distribution-stocks", eventId] });
      setQuantities({});
      setSlotId("");
      setStep("reservation");
      setReserveStep("creneau");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "La réservation n'a pas pu être enregistrée.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancel() {
    if (!reservation) return;
    try {
      setReservation(await cancelReservation(eventId, reservation.id));
      toast.success("Réservation annulée.");
      await queryClient.invalidateQueries({ queryKey: ["public-distribution-stocks", eventId] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec de l'annulation.");
    }
  }

  async function handleJoinWaitlist(taxonId: string) {
    try {
      await joinWaitlist(eventId, taxonId);
      setWaitlistTaxonIds((prev) => new Set(prev).add(taxonId));
      toast.success("Ajouté·e à la liste d'attente.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec de l'inscription à la liste d'attente.");
    }
  }

  const availableSpecies = (stocks ?? []).filter((s) => {
    const qty = availableQty(s);
    return qty === null || qty > 0;
  });
  const exhaustedSpecies = (stocks ?? []).filter((s) => availableQty(s) === 0);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-semibold text-2xl">{event.title}</h1>
          <Badge
            variant="outline"
            className={cn("border-0 px-2 py-0.5 font-normal text-xs", EVENT_STATUS_COLORS[event.status])}
          >
            {EVENT_STATUS_LABELS[event.status]}
          </Badge>
        </div>
        {event.description && <p className="mt-2 text-muted-foreground text-sm">{event.description}</p>}
        {event.general_contact && (
          <div className="mt-2 flex items-center gap-1.5 text-muted-foreground text-sm">
            <Mail className="size-3.5" />
            {event.general_contact}
          </div>
        )}
      </div>

      {isClosed && (
        <Alert>
          <AlertTitle>Événement clôturé</AlertTitle>
          <AlertDescription>
            Cet événement est clôturé : les réservations et annulations ne sont plus possibles. Vous consultez cette
            page en lecture seule.
          </AlertDescription>
        </Alert>
      )}

      {reservation?.status === "cancelled" && (
        <Alert>
          <AlertTitle>Réservation annulée</AlertTitle>
          <AlertDescription>
            Vous avez annulé votre réservation pour cet événement. Une seule réservation est possible par événement,
            même après annulation.
          </AlertDescription>
        </Alert>
      )}

      {isActive && reservation && (
        <Card className="border-2 border-primary/60">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <CheckCircle2 className="size-5 text-green-600" aria-hidden="true" />
              Ma réservation
            </CardTitle>
            <CardDescription>
              {reservation.status === "validated"
                ? "Vos arbres ont été remis. Bonne plantation !"
                : "Vos repousses ont bien été réservées. Voici ce qu'il faut retenir."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <dl className="grid gap-3 sm:grid-cols-[8rem_1fr]">
              {reservedSlot && (
                <>
                  <dt className="font-semibold">Quand</dt>
                  <dd>
                    {slotDay(reservedSlot)}, de {formatSlotTime(reservedSlot.start_time)} à{" "}
                    {formatSlotTime(reservedSlot.end_time)}
                  </dd>
                  <dt className="font-semibold">Où</dt>
                  <dd>
                    {reservedSlot.location_name}
                    {reservedSlot.address ? `, ${reservedSlot.address}` : ""}
                  </dd>
                </>
              )}
              <dt className="font-semibold">Vos plants</dt>
              <dd>
                <ul className="space-y-1">
                  {reservation.items.map((item) => (
                    <li key={item.id} className="flex items-center justify-between gap-3">
                      <span>{taxonName(item.taxon_id)}</span>
                      <span className="font-semibold tabular-nums">{item.reserved_qty}</span>
                    </li>
                  ))}
                </ul>
              </dd>
              <dt className="font-semibold">Projet</dt>
              <dd>{projectName(reservation.project_id)}</dd>
            </dl>
            {reservation.status === "confirmed" && (
              <>
                <Separator />
                <div className="space-y-2">
                  <p className="font-semibold">À savoir</p>
                  <ul className="list-disc space-y-1 pl-5">
                    <li>Nous comptons sur vous pour être ponctuels et nous signaler toute annulation.</li>
                    <li>
                      Il arrive que les quantités baissent au dernier moment, selon les arrivages. Merci de votre
                      compréhension.
                    </li>
                    <li>
                      Ces plants sont gratuits grâce à de nombreuses heures de travail bénévole : un merci aux bénévoles
                      fait toujours plaisir.
                    </li>
                    <li>Un empêchement ? Annulez ci-dessous jusqu'à 48 h avant votre créneau.</li>
                  </ul>
                </div>
                <Button
                  variant="destructive"
                  size="lg"
                  className="w-full"
                  disabled={!canCancelActive}
                  onClick={handleCancel}
                >
                  Annuler ma réservation
                </Button>
                {!canCancelActive && (
                  <p className="text-center text-muted-foreground text-sm">
                    L'annulation en ligne n'est plus possible à moins de 48 h du créneau. Prévenez l'équipe
                    {event.general_contact ? ` : ${event.general_contact}` : "."}
                  </p>
                )}
              </>
            )}
          </CardContent>
        </Card>
      )}

      {showReservation && showWizard && <StepperHeader steps={STEPPER_STEPS} activeId={step} />}

      {showReservation && showWizard && step === "identite" && (
        <GuestIdentityStep
          description="L'adresse e-mail est nécessaire pour votre réservation. Un compte Repousse est créé automatiquement — vous recevrez un e-mail avec la marche à suivre pour vous connecter la prochaine fois. Vous pouvez aussi vous connecter directement si vous avez déjà un compte."
          submitLabel="Continuer"
          onIdentityReady={handleIdentityReady}
        />
      )}

      {!isActive && !isClosed && showWizard && step === "confirmation" && guestIdentity && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CheckCircle2 className="size-4 text-green-600" />
              Vérifiez votre e-mail
            </CardTitle>
            <CardDescription className="text-xs">
              Un compte Repousse a été créé pour {guestIdentity.email}. Connectez-vous depuis le lien reçu par e-mail
              pour finaliser votre réservation.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" className="w-full" asChild>
              <Link href="/auth/v2/login">Aller à la connexion</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {showReservation && showWizard && step === "projet" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Projet de plantation</CardTitle>
            <CardDescription className="text-xs">
              Sélectionnez un de vos projets, ou créez-en un nouveau pour cette réservation.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <ProjectSelectOrCreate value={projectId} onChange={setProjectId} />
            <div className="flex items-center gap-2">
              <Button size="sm" className="ml-auto" disabled={!projectId} onClick={() => setStep("reservation")}>
                Continuer
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {showReservation && (!showWizard || step === "reservation") && blocked && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Avant de réserver</CardTitle>
            <CardDescription>
              Il reste {membershipBlocksReserve && projectBlocksReserve ? "deux choses" : "une chose"} à faire. Ensuite,
              vous pourrez choisir vos plants ici.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {membershipBlocksReserve && (
              <div className="space-y-2 rounded-xl border p-4">
                <p className="font-semibold">Adhérer à Repousse</p>
                <p className="text-muted-foreground">
                  Pour réserver, il faut être adhérent·e de l'année. L'adhésion est payante, vous en choisissez le
                  montant. Elle se fait sur HelloAsso, avec la même adresse e-mail que sur Baobab.
                </p>
                <Button asChild size="lg">
                  <a href={HELLOASSO_URL} target="_blank" rel="noreferrer">
                    Adhérer sur HelloAsso
                    <ExternalLink aria-hidden="true" />
                    <span className="sr-only">(nouvel onglet)</span>
                  </a>
                </Button>
              </div>
            )}
            {projectBlocksReserve && (
              <div className="space-y-2 rounded-xl border p-4">
                <p className="font-semibold">Décrire votre projet de plantation</p>
                <p className="text-muted-foreground">Où allez-vous planter ces arbres ?</p>
                <Button asChild size="lg">
                  <Link href="/mes-projets">
                    Décrire mon projet
                    <ArrowRight aria-hidden="true" />
                  </Link>
                </Button>
              </div>
            )}
            <Button asChild variant="link" className="px-0">
              <Link href="/espace">Voir toutes mes étapes</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {showReservation && (!showWizard || step === "reservation") && !blocked && (
        <Card>
          <CardHeader>
            <CardDescription className="font-semibold text-foreground">
              Réserver · étape {reserveIndex + 1} sur 3
            </CardDescription>
            <CardTitle className="text-lg">{RESERVE_STEPS[reserveIndex].title}</CardTitle>
            <ol className="flex gap-1.5 pt-1" aria-hidden="true">
              {RESERVE_STEPS.map((s, index) => (
                <li
                  key={s.id}
                  className={cn("h-1.5 flex-1 rounded-full", index <= reserveIndex ? "bg-primary" : "bg-muted")}
                />
              ))}
            </ol>
          </CardHeader>
          <CardContent className="space-y-5">
            {reserveStep === "creneau" && (
              <>
                {(slots ?? []).length === 0 ? (
                  <p className="text-muted-foreground">Aucun créneau n'est encore proposé pour cette distribution.</p>
                ) : (
                  <RadioGroup value={slotId} onValueChange={setSlotId} aria-label="Créneau">
                    {(slots ?? []).map((s) => (
                      <label
                        key={s.id}
                        htmlFor={`slot-${s.id}`}
                        className="flex cursor-pointer items-start gap-3 rounded-xl border p-4 has-[[data-state=checked]]:border-2 has-[[data-state=checked]]:border-primary"
                      >
                        <RadioGroupItem value={s.id} id={`slot-${s.id}`} className="mt-1 size-5" />
                        <div className="space-y-1">
                          <div className="font-semibold">{slotDay(s)}</div>
                          <div className="flex items-center gap-1.5 text-muted-foreground">
                            <Clock className="size-4" aria-hidden="true" />
                            de {formatSlotTime(s.start_time)} à {formatSlotTime(s.end_time)}
                          </div>
                          <div className="flex items-center gap-1.5 text-muted-foreground">
                            <MapPin className="size-4" aria-hidden="true" />
                            {s.location_name}
                          </div>
                        </div>
                      </label>
                    ))}
                  </RadioGroup>
                )}
                <Button size="lg" className="w-full" disabled={!slotId} onClick={() => setReserveStep("plants")}>
                  Continuer
                  <ArrowRight aria-hidden="true" />
                </Button>
              </>
            )}

            {reserveStep === "plants" && (
              <>
                {availableSpecies.length === 0 ? (
                  <p className="text-muted-foreground">
                    Il n'y a plus de plants disponibles. Vous pouvez rejoindre la liste d'attente plus bas.
                  </p>
                ) : (
                  <ul className="divide-y rounded-xl border">
                    {availableSpecies.map((s) => {
                      const max = availableQty(s);
                      const qty = quantities[s.id] ?? 0;
                      const name = taxonLabel(s.taxon_id);
                      return (
                        <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                          <div className="min-w-0">
                            <div className="font-semibold">{taxonName(s.taxon_id)}</div>
                            <div className="text-muted-foreground text-sm">
                              {max === null ? "Quantité libre" : `${max} disponibles`}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="icon-lg"
                              aria-label={`Un ${name} de moins`}
                              disabled={qty === 0}
                              onClick={() => setQuantity(s.id, qty - 1, max)}
                            >
                              <Minus />
                            </Button>
                            <Input
                              type="number"
                              inputMode="numeric"
                              min={0}
                              max={max ?? undefined}
                              aria-label={`Nombre de ${name}`}
                              className="h-11 w-16 text-center text-base tabular-nums"
                              value={qty === 0 ? "" : qty}
                              placeholder="0"
                              onChange={(e) => setQuantity(s.id, Number(e.target.value) || 0, max)}
                            />
                            <Button
                              type="button"
                              variant="outline"
                              size="icon-lg"
                              aria-label={`Un ${name} de plus`}
                              disabled={max !== null && qty >= max}
                              onClick={() => setQuantity(s.id, qty + 1, max)}
                            >
                              <Plus />
                            </Button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <p className="font-semibold" aria-live="polite">
                  {totalPlants === 0
                    ? "Aucun plant choisi pour l'instant."
                    : `${totalPlants} plant${totalPlants > 1 ? "s" : ""} choisi${totalPlants > 1 ? "s" : ""}`}
                </p>
                <div className="flex gap-3">
                  <Button variant="outline" size="lg" onClick={() => setReserveStep("creneau")}>
                    <ArrowLeft aria-hidden="true" />
                    Retour
                  </Button>
                  <Button
                    size="lg"
                    className="flex-1"
                    disabled={totalPlants === 0}
                    onClick={() => setReserveStep("verifier")}
                  >
                    Continuer
                    <ArrowRight aria-hidden="true" />
                  </Button>
                </div>
              </>
            )}

            {reserveStep === "verifier" && (
              <>
                <dl className="space-y-4">
                  <SummaryRow label="Créneau" onEdit={() => setReserveStep("creneau")}>
                    {chosenSlot ? (
                      <>
                        {slotDay(chosenSlot)}, de {formatSlotTime(chosenSlot.start_time)} à{" "}
                        {formatSlotTime(chosenSlot.end_time)}
                        <br />
                        {chosenSlot.location_name}
                        {chosenSlot.address ? `, ${chosenSlot.address}` : ""}
                      </>
                    ) : (
                      "Aucun créneau choisi"
                    )}
                  </SummaryRow>
                  <SummaryRow label="Plants" onEdit={() => setReserveStep("plants")}>
                    <ul className="space-y-1">
                      {selectedLines.map(([stockId, qty]) => {
                        const stock = (stocks ?? []).find((s) => s.id === stockId);
                        return (
                          <li key={stockId} className="flex justify-between gap-3">
                            <span>{stock ? taxonLabel(stock.taxon_id) : "Plant"}</span>
                            <span className="font-semibold tabular-nums">{qty}</span>
                          </li>
                        );
                      })}
                    </ul>
                  </SummaryRow>
                  {showWizard && (
                    <SummaryRow label="Projet" onEdit={() => setStep("projet")}>
                      {projectId ? projectName(projectId) : "Aucun projet choisi"}
                    </SummaryRow>
                  )}
                </dl>
                {!showWizard && (
                  <div className="space-y-2 rounded-xl border p-4">
                    <Label htmlFor="projet" className="font-semibold text-base">
                      Pour quel projet de plantation ?
                    </Label>
                    <ProjectSelectOrCreate value={projectId} onChange={setProjectId} />
                  </div>
                )}
                <div className="flex gap-3">
                  <Button variant="outline" size="lg" onClick={() => setReserveStep("plants")}>
                    <ArrowLeft aria-hidden="true" />
                    Retour
                  </Button>
                  <Button size="lg" className="flex-1" disabled={!canReserve} onClick={handleReserve}>
                    {submitting ? "Réservation…" : "Confirmer ma réservation"}
                  </Button>
                </div>
                {!projectId && <p className="text-muted-foreground text-sm">Choisissez un projet pour confirmer.</p>}
              </>
            )}
          </CardContent>
        </Card>
      )}

      {exhaustedSpecies.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Liste d'attente</CardTitle>
            <CardDescription className="text-xs">
              Ces espèces sont épuisées. Rejoignez la liste d'attente pour être averti·e si des plants se libèrent.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {exhaustedSpecies.map((s) => {
              const onWaitlist = waitlistTaxonIds.has(s.taxon_id);
              return (
                <div key={s.id} className="flex items-center justify-between text-sm">
                  <span>{taxonName(s.taxon_id)}</span>
                  {onWaitlist ? (
                    <Badge variant="outline" className="font-normal">
                      En liste d'attente
                    </Badge>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isClosed || !authed || blocked}
                      onClick={() => handleJoinWaitlist(s.taxon_id)}
                    >
                      Rejoindre la liste d'attente
                    </Button>
                  )}
                </div>
              );
            })}
            {!authed && !isClosed && (
              <p className="text-muted-foreground text-xs">Connectez-vous pour rejoindre une liste d'attente.</p>
            )}
          </CardContent>
        </Card>
      )}

      <Button variant="ghost" size="sm" asChild>
        <Link href="/distributions">← Retour aux distributions</Link>
      </Button>
    </div>
  );
}

function SummaryRow({ label, onEdit, children }: { label: string; onEdit: () => void; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-xl border p-4">
      <div className="min-w-0 flex-1 space-y-1">
        <dt className="font-semibold">{label}</dt>
        <dd>{children}</dd>
      </div>
      <Button variant="ghost" size="sm" onClick={onEdit}>
        Modifier<span className="sr-only"> : {label.toLowerCase()}</span>
      </Button>
    </div>
  );
}
