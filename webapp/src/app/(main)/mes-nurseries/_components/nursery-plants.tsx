"use client";

import { useState } from "react";

import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { searchAdoptants } from "@/lib/api/nurseries";
import { type Nursery, type NurseryPlant, plantDisplayName } from "@/types/nursery";
import type { Taxon } from "@/types/taxon";

export function NurseryPlants({
  nursery,
  taxa,
  onAdd,
  onRemove,
  onDeposit,
  onGive,
}: {
  nursery: Nursery | null;
  taxa: Taxon[];
  onAdd: (taxonId: string, quantity: number) => Promise<void>;
  onRemove: (plantId: string) => Promise<void>;
  onDeposit: (plantId: string, quantity: number) => Promise<void>;
  onGive?: (plantId: string, projectId: string, quantity: number) => Promise<void>;
}) {
  const [taxonId, setTaxonId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [busy, setBusy] = useState(false);
  const plants = nursery?.plants ?? [];
  const used = new Set(plants.map((plant) => plant.taxon_id).filter(Boolean));
  const available = taxa.filter((taxon) => !used.has(taxon.id));

  async function add() {
    const qty = Number(quantity);
    if (!taxonId || !Number.isInteger(qty) || qty < 1) {
      toast.error("Choisissez une espèce et une quantité d'au moins 1.");
      return;
    }
    setBusy(true);
    try {
      await onAdd(taxonId, qty);
      setTaxonId("");
      setQuantity("1");
      toast.success("Arbre ajouté.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Impossible d'ajouter cet arbre.");
    } finally {
      setBusy(false);
    }
  }

  async function run(action: () => Promise<void>, success: string): Promise<boolean> {
    setBusy(true);
    try {
      await action();
      toast.success(success);
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "L'action a échoué.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      {plants.length === 0 && <p className="text-muted-foreground text-sm">Aucun arbre pour l'instant.</p>}
      <ul className="space-y-2">
        {plants.map((plant) => (
          <PlantRow
            key={plant.id}
            plant={plant}
            name={plantDisplayName(plant, taxa)}
            busy={busy}
            canGive={Boolean(nursery && onGive)}
            onDeposit={(count) =>
              run(
                () => onDeposit(plant.id, count),
                `${count} ${count > 1 ? "arbres déposés" : "arbre déposé"} à la Clé des Champs.`,
              )
            }
            onGive={(projectId, count) =>
              run(() => onGive?.(plant.id, projectId, count) ?? Promise.resolve(), "Don enregistré sur le projet.")
            }
            onRemove={() => run(() => onRemove(plant.id), "Arbre retiré.")}
          />
        ))}
      </ul>
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-48 flex-1">
          <Select value={taxonId} onValueChange={setTaxonId}>
            <SelectTrigger aria-label="Espèce à ajouter">
              <SelectValue placeholder="Ajouter un arbre…" />
            </SelectTrigger>
            <SelectContent>
              {available.map((taxon) => (
                <SelectItem key={taxon.id} value={taxon.id}>
                  {taxon.common_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Input
          type="number"
          min={1}
          aria-label="Quantité"
          className="w-24"
          value={quantity}
          onChange={(event) => setQuantity(event.target.value)}
        />
        <Button type="button" disabled={busy} onClick={add}>
          Ajouter
        </Button>
      </div>
    </div>
  );
}

/**
 * One species in the nursery. Leaving plants at la clé des champs or giving
 * them straight to a project asks how many: a family with 10 arbutus may
 * give 1 and keep 9.
 */
function PlantRow({
  plant,
  name,
  busy,
  canGive,
  onDeposit,
  onGive,
  onRemove,
}: {
  plant: NurseryPlant;
  name: string;
  busy: boolean;
  canGive: boolean;
  onDeposit: (count: number) => Promise<boolean>;
  onGive: (projectId: string, count: number) => Promise<boolean>;
  onRemove: () => Promise<boolean>;
}) {
  const [mode, setMode] = useState<"deposit" | "gift" | null>(null);
  const [count, setCount] = useState("");
  const pending = plant.taxon_id === null;
  const qty = Number(count);
  const validQty = Number.isInteger(qty) && qty >= 1 && qty <= plant.quantity;
  const countId = `combien-${plant.id}`;

  function open(next: "deposit" | "gift") {
    setCount(String(plant.quantity));
    setMode(next);
    requestAnimationFrame(() => document.getElementById(countId)?.focus());
  }

  async function done(result: Promise<boolean>) {
    if (await result) setMode(null);
  }

  return (
    <li className="space-y-2 rounded-lg border p-2">
      <div className="flex flex-wrap items-center gap-2">
        {/* On a phone the name takes its own line: next to three buttons it was cut off. */}
        <span className="w-full text-sm sm:w-auto sm:min-w-0 sm:flex-1">
          <span className="font-medium">{name}</span>
          <span className="ml-2 text-muted-foreground tabular-nums">{plant.quantity}</span>
        </span>
        <Button
          type="button"
          size="sm"
          aria-expanded={mode === "deposit"}
          disabled={busy || pending || plant.quantity < 1}
          onClick={() => (mode === "deposit" ? setMode(null) : open("deposit"))}
        >
          Déposé à la Clé des Champs
        </Button>
        {canGive && !pending && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-expanded={mode === "gift"}
            disabled={busy || plant.quantity < 1}
            onClick={() => (mode === "gift" ? setMode(null) : open("gift"))}
          >
            Donné en direct
          </Button>
        )}
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={onRemove}>
          Retirer
        </Button>
      </div>

      {mode && (
        <div className="space-y-2 rounded-md bg-muted/40 p-2">
          <div className="flex flex-wrap items-center gap-2">
            <Label htmlFor={countId}>
              {mode === "deposit" ? "Combien en déposez-vous ?" : "Combien en donnez-vous ?"}
            </Label>
            <Input
              id={countId}
              type="number"
              inputMode="numeric"
              min={1}
              max={plant.quantity}
              className="w-20"
              value={count}
              aria-invalid={!validQty}
              onChange={(event) => setCount(event.target.value)}
            />
            <span className="text-muted-foreground text-sm">sur {plant.quantity}</span>
          </div>
          {!validQty && <p className="text-destructive text-sm">Entre 1 et {plant.quantity}.</p>}
          {mode === "deposit" ? (
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" disabled={busy || !validQty} onClick={() => done(onDeposit(qty))}>
                Confirmer le dépôt
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setMode(null)}>
                Annuler
              </Button>
            </div>
          ) : (
            <DirectGift
              disabled={busy || !validQty}
              onGive={(projectId) => done(onGive(projectId, qty))}
              onCancel={() => setMode(null)}
            />
          )}
        </div>
      )}
    </li>
  );
}

function DirectGift({
  disabled,
  onGive,
  onCancel,
}: {
  disabled: boolean;
  onGive: (projectId: string) => void;
  onCancel: () => void;
}) {
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  // null until a search ran: an empty list then means nobody matched.
  const [projects, setProjects] = useState<{ id: string; name: string; owner: string }[] | null>(null);

  async function lookup() {
    if (!query.trim()) return;
    setSearching(true);
    try {
      const people = await searchAdoptants(query.trim());
      setProjects(
        people.flatMap((person) =>
          person.projects.map((project) => ({
            id: project.id,
            name: project.name,
            owner: [person.first_name, person.last_name].filter(Boolean).join(" ") || "Adoptant",
          })),
        ),
      );
    } catch {
      toast.error("La recherche n'a pas abouti. Réessayez dans un moment.");
    } finally {
      setSearching(false);
    }
  }

  return (
    <div className="w-full space-y-2">
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void lookup();
        }}
      >
        <Input
          aria-label="Chercher un adoptant"
          className="min-w-40 flex-1"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Nom de l'adoptant"
        />
        <Button type="submit" size="sm" variant="outline" disabled={searching}>
          {searching ? "Recherche…" : "Chercher"}
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={onCancel}>
          Annuler
        </Button>
      </form>
      {projects?.length === 0 && (
        <p role="status" className="text-muted-foreground text-sm">
          Aucun projet trouvé pour ce nom. Essayez avec le nom de famille seul.
        </p>
      )}
      {projects && projects.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {projects.map((project) => (
            <Button key={project.id} type="button" size="sm" disabled={disabled} onClick={() => onGive(project.id)}>
              {project.owner} — {project.name}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
