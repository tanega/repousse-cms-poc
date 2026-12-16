"use client";

import { useRef, useState } from "react";

import { useForm } from "@tanstack/react-form";
import { Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import * as z from "zod";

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
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { deleteHedge, type Hedge, updateHedge } from "@/lib/api/impact";

const numberOrEmpty = z.string().regex(/^\d*([.,]\d+)?$/, "Un nombre, ou rien");

const schema = z.object({
  name: z.string().trim().min(2, "Donnez un nom à la haie"),
  length_m: numberOrEmpty,
  reinforced_length_m: numberOrEmpty,
  tree_count: z.string().regex(/^\d*$/, "Un nombre entier, ou rien"),
  commune: z.string(),
  year: z.string().regex(/^(\d{4})?$/, "Une année sur 4 chiffres, ou rien"),
  survival_rate: z
    .string()
    .regex(/^\d*$/, "Un nombre entre 0 et 100")
    .refine((value) => value === "" || Number(value) <= 100, "Un nombre entre 0 et 100"),
});

type Values = z.infer<typeof schema>;

const toText = (value: number | null) => (value == null ? "" : String(value));
const toNumber = (value: string) => (value.trim() ? Number(value.replace(",", ".")) : null);

function summary(hedge: Hedge) {
  return [
    hedge.length_m ? `linéaire créé ${hedge.length_m} m` : null,
    hedge.reinforced_length_m ? `renforcé ${hedge.reinforced_length_m} m` : null,
    hedge.tree_count ? `${hedge.tree_count} arbres` : null,
    hedge.commune,
    hedge.planted_on?.slice(0, 4),
    hedge.survival_rate != null ? `reprise ${hedge.survival_rate} %` : null,
  ]
    .filter(Boolean)
    .join(" — ");
}

/** One planted hedge: read at a glance, corrected or removed in place. */
export function HedgeRow({ hedge, onChanged }: { hedge: Hedge; onChanged: () => void }) {
  const [editing, setEditing] = useState(false);
  const editButton = useRef<HTMLButtonElement>(null);

  // The row and the form replace each other: move the keyboard focus along.
  function startEditing() {
    setEditing(true);
    requestAnimationFrame(() => document.getElementById(`haie-${hedge.id}-name`)?.focus());
  }

  function stopEditing() {
    setEditing(false);
    requestAnimationFrame(() => editButton.current?.focus());
  }

  async function remove() {
    try {
      await deleteHedge(hedge.id);
      toast.success(`Haie « ${hedge.name} » supprimée.`);
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec de la suppression.");
    }
  }

  return (
    <li className="py-2">
      {editing ? (
        <HedgeEditForm
          hedge={hedge}
          onCancel={stopEditing}
          onSaved={() => {
            stopEditing();
            onChanged();
          }}
        />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="min-w-0 text-sm">
            <span className="font-medium">{hedge.name}</span>
            {summary(hedge) && <span className="text-muted-foreground"> — {summary(hedge)}</span>}
          </p>
          <div className="flex gap-1">
            <Button ref={editButton} variant="ghost" size="sm" onClick={startEditing}>
              <Pencil aria-hidden="true" />
              Modifier
              <span className="sr-only"> {hedge.name}</span>
            </Button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="ghost" size="sm">
                  <Trash2 aria-hidden="true" />
                  Supprimer
                  <span className="sr-only"> {hedge.name}</span>
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Supprimer la haie « {hedge.name} » ?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Elle sort des totaux de l'impact. À utiliser pour un doublon ou une erreur de saisie.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Garder la haie</AlertDialogCancel>
                  <AlertDialogAction onClick={remove}>Supprimer</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>
      )}
    </li>
  );
}

const FIELDS: { name: keyof Values; label: string; numeric?: boolean }[] = [
  { name: "name", label: "Nom" },
  { name: "commune", label: "Commune ou adresse" },
  { name: "length_m", label: "Linéaire créé (m)", numeric: true },
  { name: "reinforced_length_m", label: "Linéaire renforcé (m)", numeric: true },
  { name: "tree_count", label: "Nombre d'arbres plantés", numeric: true },
  { name: "year", label: "Année de plantation", numeric: true },
  { name: "survival_rate", label: "Reprise (%)", numeric: true },
];

/** Keeps the exact date when the year did not change. */
function plantedOn(hedge: Hedge, year: string): string | null {
  if (!year) return null;
  if (hedge.planted_on?.startsWith(year)) return hedge.planted_on;
  return `${year}-01-01`;
}

function HedgeEditForm({ hedge, onCancel, onSaved }: { hedge: Hedge; onCancel: () => void; onSaved: () => void }) {
  const form = useForm({
    defaultValues: {
      name: hedge.name,
      length_m: toText(hedge.length_m),
      reinforced_length_m: toText(hedge.reinforced_length_m),
      tree_count: toText(hedge.tree_count),
      commune: hedge.commune ?? "",
      year: hedge.planted_on?.slice(0, 4) ?? "",
      survival_rate: toText(hedge.survival_rate),
    } satisfies Values,
    validators: { onChange: schema },
    onSubmit: async ({ value }) => {
      try {
        await updateHedge(hedge.id, {
          name: value.name.trim(),
          length_m: toNumber(value.length_m),
          reinforced_length_m: toNumber(value.reinforced_length_m),
          tree_count: toNumber(value.tree_count),
          commune: value.commune.trim() || null,
          planted_on: plantedOn(hedge, value.year),
          survival_rate: toNumber(value.survival_rate),
        });
        toast.success("Haie mise à jour.");
        onSaved();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Échec de l'enregistrement.");
      }
    },
  });

  return (
    <form
      className="space-y-4 rounded-xl border bg-muted/30 p-4"
      onSubmit={(event) => {
        event.preventDefault();
        form.handleSubmit();
      }}
    >
      <FieldGroup className="grid gap-3 sm:grid-cols-2">
        {FIELDS.map(({ name, label, numeric }) => (
          <form.Field key={name} name={name}>
            {(field) => {
              const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;
              const id = `haie-${hedge.id}-${name}`;
              return (
                <Field data-invalid={isInvalid}>
                  <FieldLabel htmlFor={id}>{label}</FieldLabel>
                  <Input
                    id={id}
                    name={field.name}
                    inputMode={numeric ? "decimal" : undefined}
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
        ))}
      </FieldGroup>
      <div className="flex flex-wrap gap-2">
        <form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting] as const}>
          {([canSubmit, isSubmitting]) => (
            <Button type="submit" disabled={!canSubmit || isSubmitting}>
              {isSubmitting ? "Enregistrement…" : "Enregistrer"}
            </Button>
          )}
        </form.Subscribe>
        <Button type="button" variant="outline" onClick={onCancel}>
          Annuler
        </Button>
      </div>
    </form>
  );
}
