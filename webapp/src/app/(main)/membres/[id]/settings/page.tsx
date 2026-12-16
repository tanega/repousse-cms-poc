"use client";

import { useEffect, useRef, useState } from "react";

import Link from "next/link";

import { useForm } from "@tanstack/react-form";
import { Bell, CircleUser, Home, KeyRound, Layers, Settings2, TreePine, Upload } from "lucide-react";
import { toast } from "sonner";
import * as z from "zod";

import { HankoProfile } from "@/components/auth/hanko-profile";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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

const ACCEPTED_AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_AVATAR_BYTES = 5_000_000;

const accountFormSchema = z.object({
  first_name: z.string().trim().min(1, "Le prénom est requis"),
  last_name: z.string().trim().min(1, "Le nom est requis"),
});

type LegacyTab = "account" | "security" | "profile" | "engagements" | "notifications";

// One page, every section visible: members no longer have to guess which tab hides what.
// `tab` keeps the old ?tab= links (bookmarks, e-mails) landing on the right section.
const sections: { id: string; tab: LegacyTab; label: string; icon: React.ReactNode }[] = [
  { id: "compte", tab: "account", label: "Mon compte", icon: <Settings2 className="size-4" /> },
  { id: "roles", tab: "engagements", label: "Mes rôles", icon: <Layers className="size-4" /> },
  { id: "notifications", tab: "notifications", label: "Notifications", icon: <Bell className="size-4" /> },
  { id: "visibilite", tab: "profile", label: "Visibilité du profil", icon: <CircleUser className="size-4" /> },
  { id: "connexion", tab: "security", label: "Connexion et sécurité", icon: <KeyRound className="size-4" /> },
];

export default function SettingsPage() {
  useEffect(() => {
    const tab = new URLSearchParams(window.location.search).get("tab");
    const target = sections.find((section) => section.tab === tab)?.id ?? window.location.hash.slice(1);
    if (target) document.getElementById(target)?.scrollIntoView({ block: "start" });
  }, []);

  return (
    <div className="max-w-3xl space-y-10">
      <div>
        <h1 className="font-semibold text-2xl">Paramètres</h1>
        <p className="mt-1 text-muted-foreground">
          Tout est sur cette page. Faites défiler, ou allez directement à une rubrique :
        </p>
        <nav aria-label="Rubriques des paramètres" className="mt-4 flex flex-wrap gap-2">
          {sections.map((section) => (
            <a
              key={section.id}
              href={`#${section.id}`}
              className="inline-flex min-h-10 items-center gap-2 rounded-full border bg-card px-4 text-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {section.icon}
              {section.label}
            </a>
          ))}
        </nav>
      </div>

      <section id="compte" className="scroll-mt-20">
        <AccountSection />
      </section>
      <section id="roles" className="scroll-mt-20">
        <EngagementsSection />
      </section>
      <section id="notifications" className="scroll-mt-20">
        <NotificationsSection />
      </section>
      <section id="visibilite" className="scroll-mt-20">
        <ProfileSection />
      </section>
      <section id="connexion" className="scroll-mt-20">
        <SecuritySection />
      </section>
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
      <SectionHeader title="Mon compte" description="Votre photo, votre prénom et votre nom." />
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
        title="Visibilité du profil"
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

const STATUS_LABELS: Record<"pending" | "rejected", string> = {
  pending: "Demande en cours",
  rejected: "Demande refusée",
};

type RoleCard = {
  id: Exclude<EngagementProfileId, "Bénévole">;
  icon: React.ElementType;
  description: string;
};

// Plain words for every member: what the role is for, nothing about "profils" or "parcours".
const roleCards: RoleCard[] = [
  {
    id: "Adoptant",
    icon: TreePine,
    description: "Vous réservez des plants aux distributions pour vos projets de plantation.",
  },
  {
    id: "Famille d'accueil",
    icon: Home,
    description: "Vous gardez de jeunes plants chez vous jusqu'à leur distribution.",
  },
];

function EngagementsSection() {
  const { isActive, join, deactivate, statusOf, isPending } = useEngagementProfiles();

  async function run(action: () => Promise<void>, success: string) {
    try {
      await action();
      toast.success(success);
    } catch (err) {
      // e.g. the API refuses to drop Famille d'accueil while nurseries remain.
      toast.error(err instanceof Error ? err.message : "Échec de la mise à jour.");
    }
  }

  return (
    <div>
      <SectionHeader
        title="Mes rôles dans l'association"
        description="Comment vous participez. Vous pouvez changer d'avis à tout moment."
      />
      <div className="space-y-3">
        {roleCards.map((role) => {
          const Icon = role.icon;
          const active = isActive(role.id);
          const status = statusOf(role.id);
          let label = "Non";
          if (active) label = "Oui";
          else if (status === "pending" || status === "rejected") label = STATUS_LABELS[status];
          let hostLink = "Devenir famille d'accueil";
          if (active) hostLink = "Mes informations d'accueil";
          else if (status === "pending") hostLink = "Voir ma demande";
          const isHostFamily = role.id === "Famille d'accueil";
          return (
            <Card key={role.id}>
              <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <Icon className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <div>
                    <p className="font-semibold">
                      {role.id} : <span className={cn(active ? "text-foreground" : "text-muted-foreground")}>{label}</span>
                    </p>
                    <p className="text-muted-foreground text-sm">{role.description}</p>
                  </div>
                </div>
                {isHostFamily && (
                  <Button asChild variant={active ? "outline" : "default"} className="shrink-0">
                    <Link href="/famille-accueil">{hostLink}</Link>
                  </Button>
                )}
                {!isHostFamily && active && (
                  <Button
                    variant="outline"
                    className="shrink-0"
                    disabled={isPending}
                    onClick={() => run(() => deactivate(role.id), "C'est noté : vous n'êtes plus adoptant·e.")}
                  >
                    Ne plus être adoptant·e
                  </Button>
                )}
                {!isHostFamily && !active && (
                  <Button
                    className="shrink-0"
                    disabled={isPending}
                    onClick={() =>
                      run(
                        () => join(role.id),
                        "C'est noté. Décrivez votre projet dans « Mes projets » pour pouvoir réserver des arbres.",
                      )
                    }
                  >
                    Devenir adoptant·e
                  </Button>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Was a row of switches that saved nothing (and offered "Nouveaux membres", which
 * members should never get). Until real preferences exist, say what is sent, honestly.
 */
function NotificationsSection() {
  return (
    <div>
      <SectionHeader title="Notifications" description="Ce que Baobab vous envoie." />
      <Card>
        <CardContent className="space-y-2 text-sm">
          <p>Baobab vous écrit seulement pour ce qui vous concerne :</p>
          <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
            <li>vos réservations de plants et les rappels avant une distribution ;</li>
            <li>la réponse à vos demandes (famille d'accueil, nouvelle espèce).</li>
          </ul>
          <p className="text-muted-foreground">
            Vous les retrouvez aussi sous la cloche, en haut de l'écran. Pas de lettre d'information, pas de publicité.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
