"use client";

import { useEffect, useState } from "react";

import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  ACADEMY_SLUGS,
  type AcademyPage,
  type AcademySlug,
  fetchAcademyPages,
  updateAcademyPage,
} from "@/lib/api/academy";
import { pastedLinksAsText } from "@/lib/paste-links";

import { AttachmentsEditor } from "./_components/attachments-editor";

const SECTION_NAMES: Record<AcademySlug, string> = {
  guide: "Guide",
  tutoriel: "Tutoriel",
  encyclopedie: "Encyclopédie",
};

export default function AdminAcademyPage() {
  const [pages, setPages] = useState<AcademyPage[]>([]);

  useEffect(() => {
    fetchAcademyPages()
      .then((loaded) =>
        // Same order as the members' page.
        setPages([...loaded].sort((a, b) => ACADEMY_SLUGS.indexOf(a.slug) - ACADEMY_SLUGS.indexOf(b.slug))),
      )
      .catch((err) => toast.error(err instanceof Error ? err.message : "Impossible de charger l'académie."));
  }, []);

  // "Modifier" on the members' page lands on its section.
  const loaded = pages.length > 0;
  useEffect(() => {
    if (!loaded || !window.location.hash) return;
    document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }, [loaded]);

  function change(slug: string, patch: Partial<AcademyPage>) {
    setPages((current) => current.map((page) => (page.slug === slug ? { ...page, ...patch } : page)));
  }

  async function save(page: AcademyPage) {
    try {
      const updated = await updateAcademyPage(page.slug, { title: page.title, body: page.body });
      change(page.slug, updated);
      toast.success("Page enregistrée.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec de l'enregistrement.");
    }
  }

  return (
    <div className="@container/main flex flex-col gap-6">
      <div>
        <h1 className="font-semibold text-2xl">Pages d'aide</h1>
        <p className="mt-1 max-w-2xl text-muted-foreground text-sm">
          Les membres lisent ces trois parties l'une après l'autre dans « Pour vous aider ». Les adresses (https://… ou
          www.…) deviennent cliquables, et un lien copié depuis un document ou une page web garde son adresse. Pour
          mettre un lien sur des mots : [les mots](https://adresse). Les documents s'ouvrent dans un nouvel onglet.
        </p>
      </div>
      {pages.map((page) => (
        <Card key={page.slug} id={page.slug} className="scroll-mt-20">
          <CardHeader>
            <CardTitle className="text-base">{SECTION_NAMES[page.slug] ?? page.slug}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <Label htmlFor={`${page.slug}-title`}>Titre</Label>
              <Input
                id={`${page.slug}-title`}
                value={page.title}
                onChange={(event) => change(page.slug, { title: event.target.value })}
              />
            </div>
            <div>
              <Label htmlFor={`${page.slug}-body`}>Texte</Label>
              <Textarea
                id={`${page.slug}-body`}
                // The textarea sizes to its content, so `rows` alone leaves a
                // two-line box for a whole guide.
                className="min-h-64"
                rows={12}
                value={page.body}
                onChange={(event) => change(page.slug, { body: event.target.value })}
                onPaste={(event) => {
                  const text = pastedLinksAsText(event.clipboardData.getData("text/html"));
                  if (text === null) return;
                  event.preventDefault();
                  const box = event.currentTarget;
                  const start = box.selectionStart;
                  const body = box.value.slice(0, start) + text + box.value.slice(box.selectionEnd);
                  change(page.slug, { body });
                  requestAnimationFrame(() => box.setSelectionRange(start + text.length, start + text.length));
                }}
              />
            </div>
            <Button type="button" onClick={() => save(page)}>
              Enregistrer le texte
            </Button>
            <div className="border-t pt-4">
              <AttachmentsEditor
                slug={page.slug}
                attachments={page.attachments ?? []}
                onChange={(attachments) => change(page.slug, { attachments })}
              />
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
