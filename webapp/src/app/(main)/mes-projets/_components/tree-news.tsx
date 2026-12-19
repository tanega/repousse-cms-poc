"use client";

import { useState } from "react";

import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { createTreeReport, type TreeReport } from "@/lib/api/projects";

const DEATH_REASONS = [
  "Sangliers et attaques de la faune",
  "Maladie",
  "Trop d’arrosage",
  "Manque d’arrosage",
  "Mauvais choix du type de sol",
  "Mauvais choix par rapport à l’exposition",
  "Canicule",
  "Tempête",
  "Gel",
  "Vandalisme",
  "Racinaire abimé",
  "Finalement on a dû l’enlever",
  "Finalement je n’ai pas eu le temps de le planter",
  "N’a pas supporté la mise en jauge",
  "Il a été mal planté",
  "Aucune idée",
  "Autre",
];

// Nobody counts 1000 trees: a rough share is enough, and a precise one
// stays possible.
const RATE_CHOICES = [
  { value: 100, label: "Tous" },
  { value: 75, label: "Les trois quarts" },
  { value: 50, label: "La moitié" },
  { value: 25, label: "Un quart" },
  { value: 0, label: "Aucun" },
];

const STATUS_LABELS: Record<NonNullable<TreeReport["status"]>, string> = {
  thriving: "ils vont bien",
  struggling: "ils ont du mal",
  dead: "ils sont morts",
};

/**
 * "How are your trees doing?" as a share of the trees that took. It used to
 * be three buttons, and one click on "they are fine" read as 100 %.
 */
export function TreeNews({
  projectId,
  reports,
  onReported,
}: {
  projectId: string;
  reports: TreeReport[];
  onReported: (report: TreeReport) => void;
}) {
  const [rate, setRate] = useState("");
  const [note, setNote] = useState("");
  // No default: a preselected reason would be sent by members who never chose it.
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const value = rate.trim() === "" ? null : Number(rate);
  const valid = value !== null && Number.isInteger(value) && value >= 0 && value <= 100;
  const rateId = `reprise-${projectId}`;

  async function send() {
    if (!valid || value === null) {
      toast.error("Indiquez combien de vos arbres ont repris, de 0 à 100 %.");
      return;
    }
    setBusy(true);
    try {
      const created = await createTreeReport(projectId, {
        survival_rate: value,
        note: note.trim() || undefined,
        reason: value < 100 && reason ? reason : undefined,
      });
      onReported(created);
      setRate("");
      setNote("");
      setReason("");
      toast.success("Merci, c'est enregistré.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec de l'envoi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <fieldset className="space-y-3">
      <legend className="font-medium text-sm">Comment vont vos arbres ?</legend>
      <p className="text-muted-foreground text-sm">Environ combien ont repris ? Une estimation suffit.</p>
      <div className="flex flex-wrap gap-2">
        {RATE_CHOICES.map((choice) => (
          <Button
            key={choice.value}
            type="button"
            variant={value === choice.value ? "default" : "outline"}
            aria-pressed={value === choice.value}
            onClick={() => setRate(String(choice.value))}
          >
            {choice.label} ({choice.value} %)
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Label htmlFor={rateId}>Ou le chiffre exact</Label>
        <Input
          id={rateId}
          type="number"
          inputMode="numeric"
          min={0}
          max={100}
          className="w-24"
          value={rate}
          onChange={(event) => setRate(event.target.value)}
        />
        <span aria-hidden="true">%</span>
      </div>
      {valid && value !== null && value < 100 && (
        <div className="space-y-1">
          <Label htmlFor={`raison-${projectId}`}>Pourquoi certains n'ont pas repris ? (facultatif)</Label>
          <Select value={reason} onValueChange={setReason}>
            <SelectTrigger id={`raison-${projectId}`}>
              <SelectValue placeholder="Choisir une raison" />
            </SelectTrigger>
            <SelectContent>
              {DEATH_REASONS.map((item) => (
                <SelectItem key={item} value={item}>
                  {item}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      <Textarea
        aria-label="Quelques mots sur vos arbres"
        value={note}
        rows={2}
        placeholder="Quelques mots, si vous voulez"
        onChange={(event) => setNote(event.target.value)}
      />
      <Button type="button" disabled={busy || !valid} onClick={send}>
        {busy ? "Envoi…" : "Envoyer"}
      </Button>
      <TreeNewsHistory reports={reports} />
    </fieldset>
  );
}

/** One line a year: the latest share given, or the older three-button answers. */
function TreeNewsHistory({ reports }: { reports: TreeReport[] }) {
  const byYear = new Map<number, TreeReport[]>();
  for (const report of reports) {
    const year = new Date(report.inserted_at).getFullYear();
    if (Number.isNaN(year)) continue;
    byYear.set(year, [...(byYear.get(year) ?? []), report]);
  }
  const years = [...byYear.entries()].sort((a, b) => b[0] - a[0]);
  if (years.length === 0) return null;

  return (
    <div className="space-y-1 text-sm">
      {years.map(([year, list]) => {
        // Reports arrive newest first.
        const latest = list.find((report) => report.survival_rate != null);
        if (latest) {
          return (
            <p key={year}>
              {year} : environ {latest.survival_rate} % ont repris
            </p>
          );
        }
        const share = (status: keyof typeof STATUS_LABELS) =>
          Math.round((100 * list.filter((report) => report.status === status).length) / list.length);
        return (
          <p key={year}>
            {year} :{" "}
            {(Object.keys(STATUS_LABELS) as (keyof typeof STATUS_LABELS)[])
              .map((status) => `${STATUS_LABELS[status]} ${share(status)} %`)
              .join(" · ")}
          </p>
        );
      })}
    </div>
  );
}
