"use client";

import { useEffect, useRef, useState } from "react";

import { useForm } from "@tanstack/react-form";
import { Bell, CircleUser, Home, KeyRound, Layers, Settings2, TreePine, Upload, Users } from "lucide-react";
import { toast } from "sonner";
import * as z from "zod";

import { HankoProfile } from "@/components/auth/hanko-profile";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { updateCurrentUser, updateVisibility, uploadAvatar } from "@/lib/api/me";
import { useCurrentUser } from "@/lib/auth/use-current-user";
import type { EngagementProfileId } from "@/lib/engagement/use-engagement-profiles";
import { useEngagementProfiles } from "@/lib/engagement/use-engagement-profiles";
import { cn } from "@/lib/utils";
import { useCurrentUserStore } from "@/stores/current-user/current-user-store";

import { HostFamilyForm } from "./_components/host-family-form";

const ACCEPTED_AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_AVATAR_BYTES = 5_000_000;

const accountFormSchema = z.object({
  first_name: z.string().trim().min(1, "Le prénom est requis"),
  last_name: z.string().trim().min(1, "Le nom est requis"),
});

type SettingsTab = "account" | "security" | "profile" | "engagements" | "notifications";

const navItems: { id: SettingsTab; label: string; icon: React.ReactNode }[] = [
  { id: "account", label: "Compte", icon: <Settings2 className="size-4" /> },
  { id: "security", label: "Connexion et sécurité", icon: <KeyRound className="size-4" /> },
  { id: "profile", label: "Profil", icon: <CircleUser className="size-4" /> },
  { id: "engagements", label: "Mes rôles dans l'asso", icon: <Layers className="size-4" /> },
  { id: "notifications", label: "Notifications", icon: <Bell className="size-4" /> },
];

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<SettingsTab>("account");

  return (
    <div className="max-w-4xl space-y-6">
      {/* Page title */}
      <div>
        <h1 className="text-2xl font-semibold">Paramètres</h1>
        <p className="mt-1 text-muted-foreground text-sm">
          Gérez les paramètres de votre compte et vos préférences de notification.
        </p>
      </div>
      <Separator />

      <div className="flex flex-col gap-8 sm:flex-row">
        {/* Left nav */}
        <nav className="flex shrink-0 flex-col gap-1 sm:w-48">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors",
                activeTab === item.id
                  ? "bg-accent text-accent-foreground font-medium"
                  : "text-muted-foreground hover:bg-accent/50 hover:text-foreground",
              )}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </nav>

        {/* Content */}
        <div className="flex-1 min-w-0">
          {activeTab === "account" && <AccountSection />}
          {activeTab === "security" && <SecuritySection />}
          {activeTab === "profile" && <ProfileSection />}
          {activeTab === "engagements" && <EngagementsSection />}
          {activeTab === "notifications" && <NotificationsSection />}
        </div>
      </div>
    </div>
  );
}

function SectionHeader({ title, description }: { title: string; description: string }) {
  return (
    <div className="mb-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="text-muted-foreground text-sm">{description}</p>
      <Separator className="mt-4" />
    </div>
  );
}

function AvatarUpload({ user, disabled }: { user: ReturnType<typeof useCurrentUser>["user"]; disabled: boolean }) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);

  const initials = [user?.first_name, user?.last_name]
    .filter(Boolean)
    .map((part) => part?.[0])
    .join("")
    .toUpperCase();

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!ACCEPTED_AVATAR_TYPES.includes(file.type)) {
      toast.error("Format d'image non supporté (jpeg, png, webp, gif uniquement).");
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      toast.error("Image trop volumineuse (5 Mo maximum).");
      return;
    }

    setIsUploading(true);
    try {
      const updated = await uploadAvatar(file);
      useCurrentUserStore.getState().setUser(updated);
      toast.success("Photo de profil mise à jour.");
    } catch {
      toast.error("Échec de l'envoi de la photo.");
    } finally {
      setIsUploading(false);
    }
  }

  return (
    <Field orientation="horizontal">
      <Avatar size="lg">
        <AvatarImage src={user?.avatar_url ?? undefined} alt="Photo de profil" />
        <AvatarFallback>{initials || <CircleUser className="size-5" />}</AvatarFallback>
      </Avatar>
      <div>
        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPTED_AVATAR_TYPES.join(",")}
          className="hidden"
          onChange={handleFileChange}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled || isUploading}
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload className="size-4" />
          {isUploading ? "Envoi…" : "Changer la photo"}
        </Button>
        <p className="mt-1 text-muted-foreground text-xs">JPEG, PNG, WebP ou GIF. 5 Mo maximum.</p>
      </div>
    </Field>
  );
}

function AccountSection() {
  const { user, isLoading } = useCurrentUser();

  const form = useForm({
    defaultValues: { first_name: "", last_name: "" },
    validators: { onChange: accountFormSchema },
    onSubmit: async ({ value }) => {
      try {
        const updated = await updateCurrentUser(value);
        useCurrentUserStore.getState().setUser(updated);
        toast.success("Profil mis à jour.");
      } catch {
        toast.error("Échec de l'enregistrement.");
      }
    },
  });

  useEffect(() => {
    if (user) {
      form.reset({ first_name: user.first_name ?? "", last_name: user.last_name ?? "" });
    }
  }, [user, form.reset]);

  return (
    <div>
      <SectionHeader title="Compte" description="Mettez à jour les paramètres de votre compte." />
      <form
        className="space-y-5 max-w-lg"
        onSubmit={(e) => {
          e.preventDefault();
          form.handleSubmit();
        }}
      >
        <FieldGroup>
          <AvatarUpload user={user} disabled={isLoading} />
          <form.Field name="first_name">
            {(field) => {
              const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;
              return (
                <Field data-invalid={isInvalid}>
                  <FieldLabel htmlFor={field.name}>Prénom</FieldLabel>
                  <Input
                    id={field.name}
                    name={field.name}
                    placeholder="Votre prénom"
                    value={field.state.value}
                    disabled={isLoading}
                    aria-invalid={isInvalid}
                    onBlur={field.handleBlur}
                    onChange={(e) => field.handleChange(e.target.value)}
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
                  <FieldLabel htmlFor={field.name}>Nom</FieldLabel>
                  <Input
                    id={field.name}
                    name={field.name}
                    placeholder="Votre nom"
                    value={field.state.value}
                    disabled={isLoading}
                    aria-invalid={isInvalid}
                    onBlur={field.handleBlur}
                    onChange={(e) => field.handleChange(e.target.value)}
                  />
                  {isInvalid && <FieldError errors={field.state.meta.errors} />}
                  <p className="text-muted-foreground text-xs">
                    Ce nom sera affiché sur votre profil et dans les communications.
                  </p>
                </Field>
              );
            }}
          </form.Field>
          <Field>
            <FieldLabel htmlFor="email">Email</FieldLabel>
            <Input id="email" type="email" value={user?.email ?? ""} disabled />
            <p className="text-muted-foreground text-xs">Contactez un administrateur pour modifier votre email.</p>
          </Field>
        </FieldGroup>
        <form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting] as const}>
          {([canSubmit, isSubmitting]) => (
            <Button type="submit" disabled={isLoading || !canSubmit || isSubmitting}>
              {isSubmitting ? "Enregistrement…" : "Mettre à jour le compte"}
            </Button>
          )}
        </form.Subscribe>
      </form>
    </div>
  );
}

function SecuritySection() {
  return (
    <div>
      <SectionHeader
        title="Connexion et sécurité"
        description="Vous vous connectez avec un code reçu par e-mail. Si vous préférez, ajoutez ici un mot de passe ou une protection supplémentaire. C'est facultatif."
      />
      <HankoProfile />
    </div>
  );
}

function ProfileSection() {
  const { user, isLoading } = useCurrentUser();
  const [isPending, setIsPending] = useState(false);
  const isPublic = user?.profile_visibility === "public";

  async function handleToggle(next: boolean) {
    setIsPending(true);
    try {
      const updated = await updateVisibility(next ? "public" : "private");
      useCurrentUserStore.getState().setUser(updated);
      toast.success(next ? "Profil rendu public." : "Profil rendu privé.");
    } catch {
      toast.error("Échec de la mise à jour de la visibilité.");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <div>
      <SectionHeader
        title="Profil"
        description="Qui peut consulter votre profil et les ressources qui y sont rattachées."
      />
      <div className="space-y-4 max-w-lg">
        <div className="flex items-center justify-between rounded-lg border p-4">
          <div className="pr-4">
            <p className="font-medium text-sm">Profil public</p>
            <p className="text-muted-foreground text-xs">Permettre aux autres membres de voir votre profil.</p>
          </div>
          <Switch
            checked={isPublic}
            disabled={isLoading || isPending}
            onCheckedChange={handleToggle}
            aria-label="Profil public"
          />
        </div>
        <p className="text-muted-foreground text-xs">
          {isPublic
            ? "Votre profil, vos profils d'engagement et vos nurseries sont visibles par tous les membres."
            : "Profil privé : vos nurseries et vos informations d'accueil ne sont visibles que par les coordinateurs."}
        </p>
      </div>
    </div>
  );
}

type EngagementProfile = {
  id: EngagementProfileId;
  icon: React.ElementType;
  colorClass: string;
  bgClass: string;
  borderClass: string;
  description: string;
  unlocks: string[];
  steps: string[];
  isDefault: boolean;
};

const engagementProfiles: EngagementProfile[] = [
  {
    id: "Bénévole",
    icon: Users,
    colorClass: "text-muted-foreground",
    bgClass: "bg-muted/60",
    borderClass: "border-border",
    description:
      "Profil par défaut. Vous participez aux ateliers, suivez les activités et restez informé·e de la vie de l'association.",
    unlocks: ["Calendrier des ateliers", "Actualités de l'association", "Espace membre", "Tableau de bord personnel"],
    steps: ["Inscription", "Activation du compte", "Onboarding guidé", "Accès à l'espace membre"],
    isDefault: true,
  },
  {
    id: "Adoptant",
    icon: TreePine,
    colorClass: "text-emerald-600 dark:text-emerald-400",
    bgClass: "bg-emerald-500/8",
    borderClass: "border-emerald-500/20",
    description:
      "Réservez des plants lors des distributions et créez vos projets de plantation personnels ou collectifs.",
    unlocks: [
      "Réservation de plants",
      "Création de projets de plantation",
      "Suivi des plantations",
      "Page profil publique",
    ],
    steps: [
      "Activation du profil",
      "Complétion des infos (localisation, espèces)",
      "Accès aux distributions",
      "Cycle plantation → suivi → rapport",
    ],
    isDefault: false,
  },
  {
    id: "Famille d'accueil",
    icon: Home,
    colorClass: "text-violet-600 dark:text-violet-400",
    bgClass: "bg-violet-500/8",
    borderClass: "border-violet-500/20",
    description:
      "Hébergez et prenez soin de jeunes plants avant leur distribution. Rôle logistique clé pour la conservation des espèces.",
    unlocks: [
      "Assignation de lots de plants",
      "Fiche d'hébergement",
      "Contact direct coordinateurs",
      "Historique d'accueil",
    ],
    steps: [
      "Activation du profil",
      "Renseignement des capacités d'accueil",
      "Visibilité des coordinateurs",
      "Accueil → suivi → remise",
    ],
    isDefault: false,
  },
];

/** Adoptant is switched on at once; Famille d'accueil waits for the team's approval. */
function joinedMessage(id: EngagementProfileId): string | undefined {
  if (id === "Bénévole") return undefined;
  if (id === "Adoptant") return "C'est fait : vous pouvez réserver des plants aux distributions.";
  return "Demande envoyée à l'équipe de l'association.";
}

function EngagementsSection() {
  const { isActive, join, deactivate, cancelRequest, statusOf, rejectionReasonOf, isPending } = useEngagementProfiles();
  // Famille d'accueil can't be requested blind: the member fills in their hosting details first.
  const [hostRequestOpen, setHostRequestOpen] = useState(false);

  async function run(action: () => Promise<void>, success?: string) {
    try {
      await action();
      if (success) toast.success(success);
    } catch (err) {
      // e.g. the API refuses to drop Famille d'accueil while nurseries remain.
      toast.error(err instanceof Error ? err.message : "Échec de la mise à jour du profil.");
    }
  }

  return (
    <div>
      <SectionHeader
        title="Mes rôles dans l'asso"
        description="Choisissez comment vous participez à l'association. Vous pouvez changer d'avis à tout moment."
      />
      <div className="space-y-4">
        {engagementProfiles.filter((profile) => profile.id !== "Bénévole").map((profile) => {
          const Icon = profile.icon;
          const active = isActive(profile.id);
          const status = statusOf(profile.id);
          const awaiting = status === "pending";
          const rejectionReason = status === "rejected" ? rejectionReasonOf(profile.id) : null;
          return (
            <Card
              key={profile.id}
              className={cn("border transition-colors", active ? profile.borderClass : "border-border")}
            >
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div
                      className={cn(
                        "flex size-9 shrink-0 items-center justify-center rounded-lg",
                        active ? profile.bgClass : "bg-muted/40",
                      )}
                    >
                      <Icon className={cn("size-4", active ? profile.colorClass : "text-muted-foreground")} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <CardTitle className="text-sm">{profile.id}</CardTitle>
                        {active ? (
                          <Badge
                            variant="outline"
                            className="border-emerald-500/20 bg-emerald-500/10 text-emerald-600 text-xs dark:text-emerald-400"
                          >
                            Actif
                          </Badge>
                        ) : awaiting ? (
                          <Badge
                            variant="outline"
                            className="border-amber-500/20 bg-amber-500/10 text-amber-600 text-xs dark:text-amber-400"
                          >
                            En attente de validation
                          </Badge>
                        ) : status === "rejected" ? (
                          <Badge
                            variant="outline"
                            className="border-destructive/20 bg-destructive/10 text-destructive text-xs"
                          >
                            Demande refusée
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-muted-foreground text-xs">
                            Inactif
                          </Badge>
                        )}
                        {profile.isDefault && (
                          <Badge variant="outline" className="text-muted-foreground text-xs">
                            Par défaut
                          </Badge>
                        )}
                      </div>
                      <CardDescription className="mt-0.5 text-xs leading-snug">{profile.description}</CardDescription>
                      {rejectionReason && (
                        <p className="mt-1 text-destructive text-xs">Motif du refus : {rejectionReason}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <Button
                      size="sm"
                      variant={active || awaiting ? "outline" : "default"}
                      disabled={profile.isDefault || awaiting || isPending}
                      onClick={() => {
                        if (!active && profile.id === "Famille d'accueil") {
                          setHostRequestOpen(true);
                          return;
                        }
                        void run(
                          () => (active ? deactivate(profile.id) : join(profile.id)),
                          active ? undefined : joinedMessage(profile.id),
                        );
                      }}
                    >
                      {profile.isDefault
                        ? "Profil par défaut"
                        : active
                          ? "Désactiver"
                          : awaiting
                            ? "En attente de validation"
                            : "Rejoindre"}
                    </Button>
                    {awaiting && (
                      <Button
                        size="sm"
                        variant="link"
                        className="h-auto p-0 text-xs"
                        disabled={isPending}
                        onClick={() => run(() => cancelRequest(profile.id), "Demande annulée.")}
                      >
                        Annuler la demande
                      </Button>
                    )}
                  </div>
                </div>
              </CardHeader>
              {active && (
                <CardContent className="pt-0">
                  <Separator className="mb-4" />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <p className="mb-2 font-medium text-xs uppercase tracking-wide text-muted-foreground">
                        Ce profil débloque
                      </p>
                      <ul className="space-y-1">
                        {profile.unlocks.map((item) => (
                          <li key={item} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            <span
                              className={cn(
                                "size-1.5 shrink-0 rounded-full",
                                active
                                  ? profile.colorClass.replace("text-", "bg-").replace("dark:text-", "dark:bg-")
                                  : "bg-muted-foreground",
                              )}
                            />
                            {item}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="mb-2 font-medium text-xs uppercase tracking-wide text-muted-foreground">Parcours</p>
                      <ol className="space-y-1">
                        {profile.steps.map((step, i) => (
                          <li key={step} className="flex items-center gap-2 text-xs text-muted-foreground">
                            <span
                              className={cn(
                                "flex size-4 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold",
                                active ? profile.bgClass : "bg-muted/60",
                                active ? profile.colorClass : "text-muted-foreground",
                              )}
                            >
                              {i + 1}
                            </span>
                            {step}
                          </li>
                        ))}
                      </ol>
                    </div>
                  </div>
                  {profile.id === "Famille d'accueil" && (
                    <>
                      <Separator className="my-4" />
                      <HostFamilyForm />
                    </>
                  )}
                </CardContent>
              )}
              {awaiting && profile.id === "Famille d'accueil" && (
                <CardContent className="pt-0">
                  <Separator className="mb-4" />
                  <p className="mb-3 text-muted-foreground text-xs">
                    Les administrateurs consultent ces informations avant de valider votre demande : vous pouvez les
                    compléter tant qu'elle est en attente.
                  </p>
                  <HostFamilyForm />
                </CardContent>
              )}
            </Card>
          );
        })}
      </div>

      <Dialog open={hostRequestOpen} onOpenChange={setHostRequestOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Rejoindre le parcours Famille d'accueil</DialogTitle>
            <DialogDescription>
              Trois informations suffisent : où, un téléphone, et combien de plants. Les arbres s'ajoutent ensuite.
            </DialogDescription>
          </DialogHeader>
          <HostFamilyForm mode="request" onRequested={() => setHostRequestOpen(false)} />
        </DialogContent>
      </Dialog>
    </div>
  );
}

function NotificationsSection() {
  return (
    <div>
      <SectionHeader title="Notifications" description="Choisissez les notifications que vous souhaitez recevoir." />
      <div className="space-y-4 max-w-lg">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Notifications par email</CardTitle>
            <CardDescription className="text-xs">Recevez des mises à jour par email.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {[
              { id: "notif-members", label: "Nouveaux membres", description: "Quand un membre rejoint l'association." },
              {
                id: "notif-projects",
                label: "Mises à jour des projets",
                description: "Avancement et nouvelles tâches.",
              },
              { id: "notif-events", label: "Événements", description: "Rappels d'événements et de plantations." },
              {
                id: "notif-digest",
                label: "Résumé hebdomadaire",
                description: "Récapitulatif de l'activité de la semaine.",
              },
            ].map((item) => (
              <div key={item.id} className="flex items-center justify-between">
                <div>
                  <p className="font-medium text-sm">{item.label}</p>
                  <p className="text-muted-foreground text-xs">{item.description}</p>
                </div>
                <Switch defaultChecked={item.id !== "notif-digest"} />
              </div>
            ))}
          </CardContent>
        </Card>
        <Button>Enregistrer les préférences</Button>
      </div>
    </div>
  );
}
