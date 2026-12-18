"use client";

import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { importGiftSheet } from "@/lib/api/impact";
import { cn } from "@/lib/utils";
import { MANAGEMENT_TYPE_LABELS } from "@/types/project";

/**
 * Picking the file used to start the import at once, with only a toast to
 * say how it went: the team read it as "I can select it but not import it".
 * Now the file is chosen, then imported with a button, and the result stays.
 */
export function SheetImport({ onImported }: { onImported: () => Promise<void> | void }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const spreadsheet = file !== null && /\.(xlsx?|ods|numbers)$/i.test(file.name);

  async function run() {
    if (!file) return;
    setBusy(true);
    setResult(null);
    try {
      const { imported } = await importGiftSheet(file);
      setResult({
        ok: true,
        text: `${imported} ligne${imported > 1 ? "s" : ""} importée${imported > 1 ? "s" : ""}. Elles remplacent l'import précédent.`,
      });
      setFile(null);
      if (input.current) input.current.value = "";
      await onImported();
    } catch (err) {
      setResult({ ok: false, text: err instanceof Error ? err.message : "Échec de l'import." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <Label htmlFor="sheet">Importer le tableur (CSV)</Label>
      <p className="text-muted-foreground text-sm">
        Dans Google Sheets : Fichier, Télécharger, format CSV. Dans Excel : Enregistrer sous, format CSV. Le nouvel
        import remplace le précédent.
      </p>
      <p className="text-muted-foreground text-sm">
        Colonne « Typologie de bénéficiaire » : les mêmes catégories que les projets de plantation (
        {Object.values(MANAGEMENT_TYPE_LABELS).join(", ")}). Sans cette colonne, la colonne « Bénéficiaire » sert
        d'indice.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          id="sheet"
          ref={input}
          type="file"
          accept=".csv,text/csv"
          className="max-w-sm"
          onChange={(event) => {
            setFile(event.target.files?.[0] ?? null);
            setResult(null);
          }}
        />
        <Button type="button" disabled={!file || spreadsheet || busy} onClick={run}>
          {busy ? "Import en cours…" : "Importer ce fichier"}
        </Button>
      </div>
      {spreadsheet && (
        <p className="text-destructive text-sm">
          Ce fichier est un classeur, pas un CSV. Enregistrez-le d'abord au format CSV, puis choisissez ce nouveau
          fichier.
        </p>
      )}
      {result && (
        <p role="status" className={cn("text-sm", result.ok ? "font-medium" : "text-destructive")}>
          {result.text}
        </p>
      )}
    </div>
  );
}
