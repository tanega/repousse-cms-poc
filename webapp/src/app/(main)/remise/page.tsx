"use client";

import { useEffect, useState } from "react";

import { HandoverPanel } from "@/app/(main)/distributions/_components/handover-panel";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { fetchPublicEvents, fetchPublicSlots } from "@/lib/api/distributions";
import { hasMinRole } from "@/lib/auth/roles";
import { useCurrentUser } from "@/lib/auth/use-current-user";
import { type DistributionEvent, EVENT_STATUS_LABELS } from "@/types/distribution";

function todayIso() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/**
 * Today's distribution if there is one, otherwise the next one coming, so a
 * volunteer opening the page on the day lands on the right list.
 */
async function pickDefault(events: DistributionEvent[]): Promise<string> {
  const published = events.filter((event) => event.status === "published");
  const today = todayIso();
  const firstDates = await Promise.all(
    published.map(async (event) => {
      const slots = await fetchPublicSlots(event.id).catch(() => []);
      const dates = slots.map((slot) => slot.date).filter((date) => date >= today);
      return { id: event.id, date: dates.sort()[0] ?? null };
    }),
  );
  const upcoming = firstDates
    .filter((entry) => entry.date !== null)
    .sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));
  return upcoming[0]?.id ?? published[0]?.id ?? events[0]?.id ?? "";
}

export default function RemisePage() {
  const { user, isLoading } = useCurrentUser();
  // Admins, and members an admin designated (`handover_volunteer`): the API
  // enforces the same rule.
  const allowed = Boolean(user && (hasMinRole(user.role, "admin") || user.handover_volunteer));
  const [events, setEvents] = useState<DistributionEvent[] | null>(null);
  const [eventId, setEventId] = useState("");

  useEffect(() => {
    if (!allowed) return;
    let cancelled = false;
    fetchPublicEvents()
      .then(async (list) => {
        const open = list.filter((event) => event.status !== "draft");
        const first = await pickDefault(open);
        if (cancelled) return;
        setEvents(open);
        setEventId(first);
      })
      .catch(() => {
        if (!cancelled) setEvents([]);
      });
    return () => {
      cancelled = true;
    };
  }, [allowed]);

  if (isLoading) return null;

  if (!allowed) {
    return (
      <div className="mx-auto max-w-xl space-y-2">
        <h1 className="font-semibold text-2xl">Remise du jour</h1>
        <p className="text-muted-foreground">
          Cette page sert aux bénévoles qui remettent les arbres le jour de la distribution. Pour y avoir accès,
          demandez à l'équipe de l'association.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-5">
      <div>
        <h1 className="font-semibold text-2xl">Remise du jour</h1>
        <p className="mt-1 text-muted-foreground">
          Quand quelqu'un repart avec ses arbres, appuyez sur « Tout est remis ». C'est ajouté à son projet.
        </p>
      </div>

      {events && events.length === 0 && (
        <p className="text-muted-foreground">Aucune distribution n'est publiée pour l'instant.</p>
      )}

      {events && events.length > 1 && (
        <Select value={eventId} onValueChange={setEventId}>
          <SelectTrigger aria-label="Distribution" className="h-12 w-full text-base">
            <SelectValue placeholder="Choisir une distribution" />
          </SelectTrigger>
          <SelectContent>
            {events.map((event) => (
              <SelectItem key={event.id} value={event.id}>
                {event.title} · {EVENT_STATUS_LABELS[event.status].toLowerCase()}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}

      {events && events.length === 1 && <p className="font-semibold text-lg">{events[0].title}</p>}

      {eventId && <HandoverPanel eventId={eventId} />}
    </div>
  );
}
