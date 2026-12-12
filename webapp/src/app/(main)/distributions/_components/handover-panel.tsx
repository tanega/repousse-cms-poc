"use client";

import { useEffect, useMemo, useState } from "react";

import { Check, Minus, Plus, Search } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fetchHandovers, type HandoverRow, recordHandover } from "@/lib/api/handover";
import { cn } from "@/lib/utils";
import { formatSlotTime } from "@/types/distribution";

type Tab = "todo" | "done";

function personName(row: HandoverRow) {
  const name = [row.user.first_name, row.user.last_name].filter(Boolean).join(" ");
  return name || row.user.email;
}

function slotKey(row: HandoverRow) {
  return row.slot ? `${row.slot.date} ${row.slot.start_time}` : "";
}

function slotLabel(row: HandoverRow) {
  if (!row.slot) return "Sans créneau";
  const day = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" }).format(
    new Date(`${row.slot.date}T00:00:00`),
  );
  return `${day.charAt(0).toUpperCase()}${day.slice(1)}, ${formatSlotTime(row.slot.start_time)} – ${formatSlotTime(row.slot.end_time)} · ${row.slot.location_name}`;
}

function speciesTotals(rows: HandoverRow[]) {
  const totals = new Map<string, number>();
  for (const row of rows) {
    for (const item of row.items) {
      const name = item.common_name ?? "Plant";
      totals.set(name, (totals.get(name) ?? 0) + item.reserved_qty);
    }
  }
  return [...totals.entries()].map(([name, quantity]) => ({ name, quantity }));
}

/** Plain-letter search: "helene" finds "Hélène". */
function normalize(text: string) {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/**
 * Distribution day, on a phone: find the person, hand over the trees, one tap.
 * "Tout est remis" records what was reserved; "Ajuster" covers the rest.
 */
export function HandoverPanel({ eventId }: { eventId: string }) {
  const [rows, setRows] = useState<HandoverRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<Tab>("todo");

  useEffect(() => {
    let cancelled = false;
    setRows(null);
    setError(null);
    fetchHandovers(eventId)
      .then((data) => {
        if (!cancelled) setRows(data.filter((row) => row.status === "confirmed" || row.status === "validated"));
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Impossible de charger les réservations.");
      });
    return () => {
      cancelled = true;
    };
  }, [eventId]);

  const sorted = useMemo(
    () =>
      [...(rows ?? [])].sort(
        (a, b) => slotKey(a).localeCompare(slotKey(b)) || personName(a).localeCompare(personName(b), "fr"),
      ),
    [rows],
  );

  if (error) return <p className="text-destructive">{error}</p>;
  if (!rows) return <p className="text-muted-foreground">Chargement des réservations…</p>;
  if (rows.length === 0) return <p className="text-muted-foreground">Personne n'a réservé pour cette distribution.</p>;

  const done = rows.filter((row) => row.status === "validated").length;
  const needle = normalize(query.trim());
  const visible = sorted.filter(
    (row) =>
      (tab === "todo" ? row.status === "confirmed" : row.status === "validated") &&
      (!needle || normalize(`${personName(row)} ${row.user.email}`).includes(needle)),
  );

  let emptyMessage = tab === "todo" ? "Tout le monde est passé. Bravo !" : "Rien de remis pour l'instant.";
  if (needle) emptyMessage = "Personne ne correspond à cette recherche.";

  function markDone(id: string, items: HandoverRow["items"]) {
    setRows(
      (current) => current?.map((row) => (row.id === id ? { ...row, status: "validated", items } : row)) ?? current,
    );
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <p className="font-semibold text-lg" aria-live="polite">
          {done} remis sur {rows.length}
        </p>
        <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
          <div className="h-full rounded-full bg-primary" style={{ width: `${(done / rows.length) * 100}%` }} />
        </div>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          aria-label="Chercher une personne"
          placeholder="Chercher un nom…"
          className="h-12 pl-10 text-base"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <fieldset className="grid min-w-0 grid-cols-2 gap-2">
        <legend className="sr-only">Afficher</legend>
        <Button
          variant={tab === "todo" ? "default" : "outline"}
          size="lg"
          aria-pressed={tab === "todo"}
          onClick={() => setTab("todo")}
        >
          À remettre ({rows.length - done})
        </Button>
        <Button
          variant={tab === "done" ? "default" : "outline"}
          size="lg"
          aria-pressed={tab === "done"}
          onClick={() => setTab("done")}
        >
          Déjà remis ({done})
        </Button>
      </fieldset>

      {visible.length === 0 && <p className="py-6 text-center text-muted-foreground">{emptyMessage}</p>}

      <ul className="space-y-3">
        {visible.map((row, index) => (
          <li key={row.id}>
            {(index === 0 || slotKey(visible[index - 1]) !== slotKey(row)) && (
              <p className="mt-2 mb-2 font-semibold text-muted-foreground text-sm">{slotLabel(row)}</p>
            )}
            <HandoverCard eventId={eventId} row={row} onDone={markDone} />
          </li>
        ))}
      </ul>

      <details className="rounded-xl border p-4">
        <summary className="cursor-pointer font-semibold">Total des plants réservés</summary>
        <ul className="mt-3 space-y-1">
          {speciesTotals(rows).map((line) => (
            <li key={line.name} className="flex justify-between gap-3">
              <span>{line.name}</span>
              <span className="font-semibold tabular-nums">{line.quantity}</span>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

function HandoverCard({
  eventId,
  row,
  onDone,
}: {
  eventId: string;
  row: HandoverRow;
  onDone: (id: string, items: HandoverRow["items"]) => void;
}) {
  const [adjusting, setAdjusting] = useState(false);
  const [busy, setBusy] = useState(false);
  const reserved = () => Object.fromEntries(row.items.map((item) => [item.taxon_id, item.reserved_qty]));
  const [quantities, setQuantities] = useState<Record<string, number>>(reserved);
  const isDone = row.status === "validated";
  const name = personName(row);
  const total = Object.values(quantities).reduce((sum, qty) => sum + qty, 0);

  async function save(useReserved: boolean) {
    const items = row.items
      .map((item) => ({
        taxon_id: item.taxon_id,
        quantity: useReserved ? item.reserved_qty : (quantities[item.taxon_id] ?? 0),
      }))
      .filter((item) => item.quantity > 0);
    if (items.length === 0) return;

    setBusy(true);
    try {
      await recordHandover(eventId, row.id, items);
      toast.success(`C'est noté pour ${name}.`);
      onDone(
        row.id,
        row.items.map((item) => ({
          ...item,
          distributed_qty: items.find((line) => line.taxon_id === item.taxon_id)?.quantity ?? 0,
        })),
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "La remise n'a pas pu être enregistrée.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={cn("space-y-3 rounded-xl border p-4", isDone && "bg-muted/40")}>
      <div className="flex items-start justify-between gap-3">
        <p className="font-semibold text-lg leading-snug">{name}</p>
        {isDone && (
          <Badge className="shrink-0 gap-1">
            <Check className="size-3.5" aria-hidden="true" />
            Remis
          </Badge>
        )}
      </div>

      <ul className="space-y-2">
        {row.items.map((item) => {
          const label = item.common_name ?? "Plant";
          const qty = quantities[item.taxon_id] ?? 0;
          return (
            <li key={item.taxon_id} className="flex flex-wrap items-center justify-between gap-2">
              <span>
                {label}
                {!adjusting && (
                  <span className="ml-2 font-semibold tabular-nums">
                    × {isDone ? (item.distributed_qty ?? item.reserved_qty) : item.reserved_qty}
                  </span>
                )}
              </span>
              {adjusting && (
                <span className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="icon-lg"
                    aria-label={`Un ${label} de moins`}
                    disabled={qty === 0}
                    onClick={() => setQuantities((q) => ({ ...q, [item.taxon_id]: Math.max(0, qty - 1) }))}
                  >
                    <Minus />
                  </Button>
                  <span className="w-8 text-center font-semibold text-lg tabular-nums" aria-live="polite">
                    {qty}
                  </span>
                  <Button
                    variant="outline"
                    size="icon-lg"
                    aria-label={`Un ${label} de plus`}
                    onClick={() => setQuantities((q) => ({ ...q, [item.taxon_id]: qty + 1 }))}
                  >
                    <Plus />
                  </Button>
                </span>
              )}
            </li>
          );
        })}
      </ul>

      {!isDone && !adjusting && (
        <div className="flex gap-2">
          <Button size="lg" className="flex-1" disabled={busy} onClick={() => save(true)}>
            <Check aria-hidden="true" />
            {busy ? "Enregistrement…" : "Tout est remis"}
          </Button>
          <Button variant="outline" size="lg" disabled={busy} onClick={() => setAdjusting(true)}>
            Ajuster
          </Button>
        </div>
      )}

      {!isDone && adjusting && (
        <div className="space-y-2">
          <div className="flex gap-2">
            <Button size="lg" className="flex-1" disabled={busy || total === 0} onClick={() => save(false)}>
              {busy ? "Enregistrement…" : `Enregistrer (${total} plant${total > 1 ? "s" : ""})`}
            </Button>
            <Button
              variant="outline"
              size="lg"
              disabled={busy}
              onClick={() => {
                setAdjusting(false);
                setQuantities(reserved());
              }}
            >
              Annuler
            </Button>
          </div>
          {total === 0 && (
            <p className="text-muted-foreground text-sm">
              Si la personne n'est pas venue, laissez sa réservation telle quelle.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
