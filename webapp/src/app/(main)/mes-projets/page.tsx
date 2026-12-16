"use client";

import { useEffect, useRef, useState } from "react";

import { useForm } from "@tanstack/react-form";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import * as z from "zod";

import { AdresseSearchBox } from "@/app/(main)/admin/projets-plantation/_components/adresse-search-box";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { requestProfile } from "@/lib/api/me";
import {
  archiveProject,
  createProject,
  createTreeReport,
  fetchProjectPlantings,
  fetchProjects,
  fetchTreeReports,
  type ProjectPlanting,
  type TreeReport,
  updateProject,
} from "@/lib/api/projects";
import { useCurrentUser } from "@/lib/auth/use-current-user";
import type { Project } from "@/types/project";

const STATUS_LABELS: Record<TreeReport["status"], string> = {
  thriving: "Ils vont bien",
  struggling: "Ils ont du mal",
  dead: "Ils sont morts",
};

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

const PLACE_KINDS = [
  ["farmer", "Une exploitation agricole"],
  ["collective", "Un jardin ou une forêt comestible partagée"],
  ["condominium", "Un jardin de copropriété"],
  ["individual", "Un jardin de particulier"],
  ["school", "Un établissement scolaire"],
  ["public_space", "Un espace public, une entreprise ou un tiers-lieu"],
  ["other", "Autres"],
];

export default function MesProjetsPage() {
  const { user } = useCurrentUser();
  const [projects, setProjects] = useState<Project[]>([]);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [planterLevel, setPlanterLevel] = useState("debutant");
  const [mulch, setMulch] = useState("paille");
  const [placeKind, setPlaceKind] = useState("individual");
  const [desiredTrees, setDesiredTrees] = useState("");
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  // Until the list arrives we don't know whether this is a first visit.
  const [loaded, setLoaded] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const adoptant = user?.profiles.find((profile) => profile.profile_type === "adoptant");
  const hasProjects = projects.length > 0;

  async function load() {
    try {
      setProjects(await fetchProjects());
    } finally {
      setLoaded(true);
    }
  }

  function openForm() {
    setShowForm(true);
    requestAnimationFrame(() => document.getElementById("projet-nom")?.focus());
  }

  useEffect(() => {
    load().catch((err) => toast.error(err instanceof Error ? err.message : "Impossible de charger vos projets."));
  }, []);

  async function submit() {
    if (name.trim().length < 2) {
      toast.error("Donnez un nom à votre projet.");
      return;
    }
    setBusy(true);
    try {
      if (!adoptant || adoptant.status === "rejected") {
        try {
          await requestProfile("adoptant");
        } catch (err) {
          const message = err instanceof Error ? err.message : "";
          if (!message.includes("déjà")) throw err;
        }
      }
      await createProject({
        name: name.trim(),
        address: address.trim() || null,
        lat,
        lng,
        management_type: placeKind === "farmer" ? "farmer" : placeKind === "school" ? "school" : placeKind === "condominium" ? "condominium" : placeKind === "collective" ? "collective" : placeKind === "public_space" ? "public_space" : "individual",
        planter_level: planterLevel,
        mulch,
        place_kind: placeKind,
        desired_tree_count: desiredTrees.trim() ? Number(desiredTrees) : null,
      });
      setName("");
      setAddress("");
      setDesiredTrees("");
      setShowForm(false);
      toast.success("Projet créé.");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec de la création.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="@container/main flex flex-col gap-6">
      <div>
        <h1 className="font-semibold text-2xl">Mes projets de plantation</h1>
        <p className="mt-1 text-muted-foreground text-sm">
          {adoptant?.status === "pending"
            ? "Votre parcours adoptant est en attente de validation. Vous pouvez déjà décrire vos projets."
            : "Chaque adhérent·e peut avoir plusieurs projets de plantation, par exemple « chez papi » ou « projet de haie ». Vous devez renseigner ces informations pour pouvoir récupérer des arbres via Repousse."}
        </p>
      </div>

      {projects.map((project) => (
        <ProjectCard
          key={project.id}
          project={project}
          isOwner={project.owner_id === user?.id}
          onChanged={(updated) => setProjects((current) => current.map((p) => (p.id === updated.id ? updated : p)))}
          onRemoved={() => setProjects((current) => current.filter((p) => p.id !== project.id))}
        />
      ))}

      {loaded && hasProjects && !showForm && (
        <Button variant="outline" className="self-start" onClick={openForm}>
          <Plus aria-hidden="true" />
          Ajouter un autre projet
        </Button>
      )}

      {loaded && (!hasProjects || showForm) && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{hasProjects ? "Un autre projet" : "Nouveau projet"}</CardTitle>
            <CardDescription>
              {hasProjects
                ? "Par exemple chez un proche, ou une haie."
                : "Avec votre premier projet, vous devenez adoptant·e : vous pourrez réserver des arbres."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <Label htmlFor="projet-nom">Nom du projet</Label>
              <Input id="projet-nom" value={name} onChange={(event) => setName(event.target.value)} placeholder="Haie du jardin" />
            </div>
            <div>
              <Label htmlFor="projet-adresse">Adresse</Label>
              <AdresseSearchBox
                id="projet-adresse"
                value={address}
                placeholder="12 rue des Lilas, Nantes"
                onInputChange={(value) => {
                  setAddress(value);
                  setLat(null);
                  setLng(null);
                }}
                onSelect={(suggestion) => {
                  setAddress(suggestion.label);
                  setLat(suggestion.lat);
                  setLng(suggestion.lng);
                }}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <Label>Niveau</Label>
                <Select value={planterLevel} onValueChange={setPlanterLevel}>
                  <SelectTrigger aria-label="Niveau du planteur"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="debutant">Débutant·e</SelectItem>
                    <SelectItem value="experimente">Expérimenté·e</SelectItem>
                    <SelectItem value="professionnel">Professionnel·le</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Paillage</Label>
                <Select value={mulch} onValueChange={setMulch}>
                  <SelectTrigger aria-label="Paillage"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="paille">Paille</SelectItem>
                    <SelectItem value="brf">BRF</SelectItem>
                    <SelectItem value="aucun">Pas encore</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Type de lieu</Label>
                <Select value={placeKind} onValueChange={setPlaceKind}>
                  <SelectTrigger aria-label="Type de lieu"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {PLACE_KINDS.map(([value, label]) => (
                      <SelectItem key={value} value={value}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label htmlFor="projet-arbres">Nombre d'arbres que vous aimeriez planter cette année</Label>
              <Input
                id="projet-arbres"
                type="number"
                min={1}
                value={desiredTrees}
                onChange={(event) => setDesiredTrees(event.target.value)}
                placeholder="Sur ce projet"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button disabled={busy} onClick={submit}>
                {busy ? "Création…" : "Créer mon projet"}
              </Button>
              {hasProjects && (
                <Button variant="outline" onClick={() => setShowForm(false)}>
                  Annuler
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

const editSchema = z.object({
  name: z.string().trim().min(2, "Donnez un nom à votre projet"),
  address: z.string(),
  lat: z.number().nullable(),
  lng: z.number().nullable(),
  desired_tree_count: z.string().regex(/^\d*$/, "Un nombre, ou rien"),
});

interface ProjectCardProps {
  project: Project;
  isOwner: boolean;
  onChanged: (project: Project) => void;
  onRemoved: () => void;
}

function ProjectCard({ project, isOwner, onChanged, onRemoved }: ProjectCardProps) {
  // null until loaded: "Supprimer" must not flash before we know no tree was received.
  const [plantings, setPlantings] = useState<ProjectPlanting[] | null>(null);
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const editButton = useRef<HTMLButtonElement>(null);
  const [reports, setReports] = useState<TreeReport[]>([]);
  const [note, setNote] = useState("");
  const [reason, setReason] = useState(DEATH_REASONS[0]);

  useEffect(() => {
    fetchProjectPlantings(project.id).then(setPlantings).catch(() => setPlantings(null));
    fetchTreeReports(project.id).then(setReports).catch(() => setReports([]));
  }, [project.id]);

  async function report(status: TreeReport["status"]) {
    try {
      const created = await createTreeReport(project.id, {
        status,
        note: note.trim() || undefined,
        reason: status === "dead" ? reason : undefined,
      });
      setReports((current) => [created, ...current]);
      setNote("");
      toast.success("Merci, c'est enregistré.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec de l'envoi.");
    }
  }

  async function remove() {
    setRemoving(true);
    try {
      await archiveProject(project.id);
      toast.success(`Projet « ${project.name} » supprimé.`);
      onRemoved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec de la suppression.");
      setRemoving(false);
    }
  }

  // The button and the form replace each other: move the keyboard focus along.
  function startEditing() {
    setEditing(true);
    requestAnimationFrame(() => document.getElementById(`nom-${project.id}`)?.focus());
  }

  function stopEditing() {
    setEditing(false);
    requestAnimationFrame(() => editButton.current?.focus());
  }

  // Once trees are attached the project is part of the association's records,
  // and a historical project received its trees before Baobab.
  const canRemove = isOwner && !project.historical && plantings !== null && plantings.length === 0;

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
        <div className="min-w-0">
          <CardTitle className="text-base">{project.name}</CardTitle>
          <CardDescription>
            {project.address || "Adresse non renseignée"}
            {project.desired_tree_count ? ` · ${project.desired_tree_count} arbres souhaités cette année` : ""}
          </CardDescription>
        </div>
        {isOwner && !editing && (
          <div className="flex flex-wrap gap-2">
            <Button ref={editButton} variant="outline" onClick={startEditing}>
              <Pencil aria-hidden="true" />
              Modifier
              <span className="sr-only"> le projet {project.name}</span>
            </Button>
            {canRemove && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="outline" disabled={removing}>
                    <Trash2 aria-hidden="true" />
                    Supprimer
                    <span className="sr-only"> le projet {project.name}</span>
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Supprimer le projet « {project.name} » ?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Il disparaîtra de votre liste. Aucun arbre ne lui a encore été donné.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Garder le projet</AlertDialogCancel>
                    <AlertDialogAction onClick={remove}>Supprimer</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </div>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {editing && (
          <ProjectEditForm
            project={project}
            onCancel={stopEditing}
            onSaved={(updated) => {
              onChanged(updated);
              stopEditing();
            }}
          />
        )}
        <div>
          <p className="font-medium text-sm">Arbres reçus</p>
          {project.historical && (
            <p className="text-muted-foreground text-sm">
              Projet enregistré avant Baobab : les arbres que vous avez déjà reçus ne sont pas détaillés ici.
            </p>
          )}
          {plantings?.length === 0 && !project.historical && (
            <p className="text-muted-foreground text-sm">
              Aucun arbre rattaché pour l'instant.
              {isOwner && " Tant que c'est le cas, vous pouvez supprimer ce projet."}
            </p>
          )}
          {(plantings ?? []).map((planting) => (
            <p key={planting.id} className="text-sm">
              {planting.quantity} {planting.common_name ?? "arbres"}
            </p>
          ))}
        </div>
        <div className="space-y-2">
          <p className="font-medium text-sm">Comment vont vos arbres ?</p>
          <Textarea value={note} rows={2} placeholder="Quelques mots, si vous voulez" onChange={(event) => setNote(event.target.value)} />
          <Select value={reason} onValueChange={setReason}>
            <SelectTrigger aria-label="Pourquoi cet arbre est mort"><SelectValue /></SelectTrigger>
            <SelectContent>
              {DEATH_REASONS.map((item) => (
                <SelectItem key={item} value={item}>{item}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(STATUS_LABELS) as TreeReport["status"][]).map((status) => (
              <Button key={status} variant="outline" size="sm" onClick={() => report(status)}>
                {STATUS_LABELS[status]}
              </Button>
            ))}
          </div>
          {reports[0] && (
            <p className="text-muted-foreground text-xs">Dernière nouvelle : {STATUS_LABELS[reports[0].status]}</p>
          )}
          <SurvivalRates reports={reports} />
        </div>
      </CardContent>
    </Card>
  );
}

function ProjectEditForm({
  project,
  onCancel,
  onSaved,
}: {
  project: Project;
  onCancel: () => void;
  onSaved: (project: Project) => void;
}) {
  const form = useForm({
    defaultValues: {
      name: project.name,
      address: project.address ?? "",
      lat: project.lat,
      lng: project.lng,
      desired_tree_count: project.desired_tree_count ? String(project.desired_tree_count) : "",
    },
    validators: { onChange: editSchema },
    onSubmit: async ({ value }) => {
      try {
        const updated = await updateProject(project.id, {
          name: value.name.trim(),
          address: value.address.trim() || null,
          lat: value.lat,
          lng: value.lng,
          desired_tree_count: value.desired_tree_count ? Number(value.desired_tree_count) : null,
        });
        toast.success("Projet mis à jour.");
        onSaved(updated);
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
      <FieldGroup>
        <form.Field name="name">
          {(field) => {
            const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;
            return (
              <Field data-invalid={isInvalid}>
                <FieldLabel htmlFor={`nom-${project.id}`}>Nom du projet</FieldLabel>
                <Input
                  id={`nom-${project.id}`}
                  name={field.name}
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
        <form.Field name="address">
          {(field) => (
            <Field>
              <FieldLabel htmlFor={`adresse-${project.id}`}>Adresse</FieldLabel>
              <AdresseSearchBox
                id={`adresse-${project.id}`}
                value={field.state.value}
                placeholder="12 rue des Lilas, Nantes"
                onInputChange={(value) => {
                  field.handleChange(value);
                  form.setFieldValue("lat", null);
                  form.setFieldValue("lng", null);
                }}
                onSelect={(suggestion) => {
                  field.handleChange(suggestion.label);
                  form.setFieldValue("lat", suggestion.lat);
                  form.setFieldValue("lng", suggestion.lng);
                }}
              />
            </Field>
          )}
        </form.Field>
        <form.Field name="desired_tree_count">
          {(field) => {
            const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;
            return (
              <Field data-invalid={isInvalid}>
                <FieldLabel htmlFor={`arbres-${project.id}`}>
                  Nombre d'arbres que vous aimeriez planter cette année
                </FieldLabel>
                <Input
                  id={`arbres-${project.id}`}
                  name={field.name}
                  type="number"
                  min={1}
                  inputMode="numeric"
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

function SurvivalRates({ reports }: { reports: TreeReport[] }) {
  const byYear = new Map<number, TreeReport[]>();
  for (const report of reports) {
    const year = new Date(report.inserted_at).getFullYear();
    if (Number.isNaN(year)) continue;
    const list = byYear.get(year) ?? [];
    list.push(report);
    byYear.set(year, list);
  }
  const years = [...byYear.entries()].sort((a, b) => b[0] - a[0]);
  if (years.length === 0) return null;

  return (
    <div className="space-y-1 text-sm">
      {years.map(([year, list]) => {
        const share = (status: TreeReport["status"]) => Math.round((100 * list.filter((item) => item.status === status).length) / list.length);
        return (
          <p key={year}>
            {year} : ils vont bien {share("thriving")} % · ils vont mal {share("struggling")} % · ils sont morts {share("dead")} %
          </p>
        );
      })}
    </div>
  );
}
