"use client";

import { useEffect, useState } from "react";

import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { createGift, createHedge, fetchImpact, importGiftSheet, syncHelloAsso, type Gift, type Hedge, type ImpactSummary } from "@/lib/api/impact";
import { fetchPublicTaxa } from "@/lib/api/taxa";
import { MANAGEMENT_TYPE_LABELS, type ManagementType } from "@/types/project";
import type { Taxon } from "@/types/taxon";

import { HedgeRow } from "./_components/hedge-row";

export default function ImpactPage() {
  const [summary, setSummary] = useState<ImpactSummary | null>(null);
  const [gifts, setGifts] = useState<Gift[]>([]);
  const [hedges, setHedges] = useState<Hedge[]>([]);
  const [taxa, setTaxa] = useState<Taxon[]>([]);
  const [giftTaxon, setGiftTaxon] = useState("");
  const [giftQty, setGiftQty] = useState("10");
  const [giftNote, setGiftNote] = useState("");
  const [hedgeName, setHedgeName] = useState("");
  const [hedgeLength, setHedgeLength] = useState("");
  const [hedgeReinforced, setHedgeReinforced] = useState("");
  const [hedgeYear, setHedgeYear] = useState("");
  const [hedgeTrees, setHedgeTrees] = useState("");
  const [hedgeCommune, setHedgeCommune] = useState("");
  const [hedgeRate, setHedgeRate] = useState("");

  async function load() {
    const payload = await fetchImpact();
    setSummary(payload.data);
    setGifts(payload.gifts);
    setHedges(payload.hedges);
  }

  useEffect(() => {
    load().catch((err) => toast.error(err instanceof Error ? err.message : "Impossible de charger l'impact."));
    fetchPublicTaxa()
      .then(setTaxa)
      .catch(() => setTaxa([]));
  }, []);

  async function saveGift() {
    const quantity = Number(giftQty);
    if (!giftTaxon || !Number.isInteger(quantity) || quantity < 1) {
      toast.error("Choisissez une espèce et une quantité.");
      return;
    }
    try {
      await createGift({ taxon_id: giftTaxon, quantity, note: giftNote || undefined });
      setGiftNote("");
      toast.success("Arbres déjà offerts enregistrés.");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec de l'enregistrement.");
    }
  }

  async function saveHedge() {
    const rate = hedgeRate.trim() ? Number(hedgeRate) : null;
    const length = hedgeLength.trim() ? Number(hedgeLength) : null;
    if (hedgeName.trim().length < 2) {
      toast.error("Donnez un nom à la haie.");
      return;
    }
    try {
      await createHedge({
        name: hedgeName.trim(),
        length_m: length,
        reinforced_length_m: hedgeReinforced.trim() ? Number(hedgeReinforced) : null,
        tree_count: hedgeTrees.trim() ? Number(hedgeTrees) : null,
        commune: hedgeCommune.trim() || null,
        planted_on: hedgeYear.trim() ? `${hedgeYear.trim()}-01-01` : null,
        survival_rate: rate,
      });
      setHedgeName("");
      setHedgeLength("");
      setHedgeReinforced("");
      setHedgeYear("");
      setHedgeTrees("");
      setHedgeCommune("");
      setHedgeRate("");
      toast.success("Haie enregistrée.");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec de l'enregistrement.");
    }
  }

  return (
    <div className="@container/main flex flex-col gap-6">
      <div>
        <h1 className="font-semibold text-2xl">Impact</h1>
        {summary?.note ? (
          <details className="mt-1 max-w-2xl text-muted-foreground text-sm">
            <summary className="w-fit cursor-pointer text-link underline underline-offset-4">Comment c'est calculé ?</summary>
            <p className="mt-1">{summary.note}</p>
          </details>
        ) : null}
        {summary && summary.communes_unplaced > 0 ? (
          <p className="mt-1 text-muted-foreground text-sm">
            {summary.communes_unplaced} don{summary.communes_unplaced > 1 ? "s" : ""} sans commune placée.
            Rechargez la page pour en placer d'autres.
          </p>
        ) : null}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Arbres déjà donnés</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm">
            Sans suivi, jusqu'à fin 2026 : {summary?.sheet_untracked ?? 0}. Avec suivi, à partir de 2027 :{" "}
            {summary?.sheet_tracked ?? 0}.
          </p>
          <Label htmlFor="sheet">Importer le tableur (CSV)</Label>
          <p className="text-muted-foreground text-sm">
            Colonne « Typologie de bénéficiaire » : les mêmes catégories que les projets de plantation (
            {Object.values(MANAGEMENT_TYPE_LABELS).join(", ")}). Sans cette colonne, la colonne « Bénéficiaire » sert
            d'indice.
          </p>
          <Input
            id="sheet"
            type="file"
            accept=".csv,text/csv"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              importGiftSheet(file)
                .then((result) => {
                  toast.success(`${result.imported} lignes importées.`);
                  return load();
                })
                .catch((err) => toast.error(err instanceof Error ? err.message : "Échec de l'import."));
            }}
          />
          {(summary?.by_beneficiary_type ?? []).length > 0 && (
            <div className="text-sm">
              <p className="font-medium">Par typologie de bénéficiaire</p>
              <ul className="max-w-md divide-y">
                {summary?.by_beneficiary_type?.map((row) => (
                  <li key={row.type} className="flex justify-between gap-4 py-1.5">
                    <span>{MANAGEMENT_TYPE_LABELS[row.type as ManagementType] ?? "Autre"}</span>
                    <span className="font-medium tabular-nums">{row.quantity}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="space-y-1 text-sm">
            {(summary?.cities ?? []).map((city) => (
              <p key={`${city.city}-${city.postal_code}`}>
                {city.city}
                {city.postal_code ? ` (${city.postal_code})` : ""} · {city.quantity}
              </p>
            ))}
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              syncHelloAsso()
                .then((result) => toast.success(`${result.updated} compte(s) marqués à jour.`))
                .catch((err) => toast.error(err instanceof Error ? err.message : "HelloAsso n'a pas répondu."))
            }
          >
            Synchroniser les adhésions HelloAsso
          </Button>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Arbres donnés</CardTitle>
          </CardHeader>
          <CardContent className="font-semibold text-3xl tabular-nums">{summary?.trees_given ?? "—"}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">CO₂ par an</CardTitle>
          </CardHeader>
          <CardContent className="font-semibold text-3xl tabular-nums">{tonnes(summary?.co2_annual_tonnes)}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">CO₂ sur la durée</CardTitle>
          </CardHeader>
          <CardContent className="font-semibold text-3xl tabular-nums">{tonnes(summary?.co2_lifetime_tonnes)}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Haies</CardTitle>
          </CardHeader>
          <CardContent className="font-semibold text-3xl tabular-nums">{summary?.hedge_count ?? "—"}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Reprise moyenne</CardTitle>
          </CardHeader>
          <CardContent className="font-semibold text-3xl tabular-nums">
            {summary?.mean_survival_rate == null ? "—" : `${summary.mean_survival_rate} %`}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Arbres déjà offerts</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {gifts.map((gift) => (
            <p key={gift.id} className="text-sm">
              {gift.quantity} {gift.common_name ?? "arbres"}
              {gift.note ? ` — ${gift.note}` : ""}
            </p>
          ))}
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-48 flex-1">
              <Label>Espèce</Label>
              <Select value={giftTaxon} onValueChange={setGiftTaxon}>
                <SelectTrigger aria-label="Espèce déjà offerte">
                  <SelectValue placeholder="Espèce" />
                </SelectTrigger>
                <SelectContent>
                  {taxa.map((taxon) => (
                    <SelectItem key={taxon.id} value={taxon.id}>
                      {taxon.common_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="gift-qty">Quantité</Label>
              <Input id="gift-qty" type="number" min={1} className="w-24" value={giftQty} onChange={(e) => setGiftQty(e.target.value)} />
            </div>
            <div className="min-w-48 flex-1">
              <Label htmlFor="gift-note">Note</Label>
              <Input id="gift-note" value={giftNote} onChange={(e) => setGiftNote(e.target.value)} />
            </div>
            <Button onClick={saveGift}>Enregistrer</Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Haies plantées</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {hedges.length > 0 && (
            <ul className="divide-y border-y">
              {hedges.map((hedge) => (
                <HedgeRow
                  key={hedge.id}
                  hedge={hedge}
                  // Totals and the average survival change too: reload them.
                  onChanged={() => load()}
                />
              ))}
            </ul>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label htmlFor="hedge-name">Nom</Label>
              <Input id="hedge-name" value={hedgeName} onChange={(e) => setHedgeName(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="hedge-length">Linéaire créé (m)</Label>
              <Input id="hedge-length" type="number" min={0} value={hedgeLength} onChange={(e) => setHedgeLength(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="hedge-reinforced">Linéaire renforcé (m)</Label>
              <Input id="hedge-reinforced" type="number" min={0} value={hedgeReinforced} onChange={(e) => setHedgeReinforced(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="hedge-year">Année de plantation</Label>
              <Input id="hedge-year" type="number" min={1990} max={2100} value={hedgeYear} onChange={(e) => setHedgeYear(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="hedge-trees">Nombre d'arbres plantés</Label>
              <Input id="hedge-trees" type="number" min={0} value={hedgeTrees} onChange={(e) => setHedgeTrees(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="hedge-commune">Commune ou adresse</Label>
              <Input id="hedge-commune" value={hedgeCommune} onChange={(e) => setHedgeCommune(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="hedge-rate">Reprise (%)</Label>
              <Input id="hedge-rate" type="number" min={0} max={100} value={hedgeRate} onChange={(e) => setHedgeRate(e.target.value)} />
            </div>
          </div>
          <Button onClick={saveHedge}>Enregistrer la haie</Button>
        </CardContent>
      </Card>
    </div>
  );
}

function tonnes(value: number | null | undefined) {
  if (value == null) return "—";
  return `${value.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} t`;
}
