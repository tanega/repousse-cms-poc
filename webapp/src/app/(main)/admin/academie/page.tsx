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
          Les membres lisent ces trois parties l'une après l'autre dans « Pour vous aider ». Les liens collés dans le
          texte deviennent cliquables ; les documents s'ouvrent dans un nouvel onglet.
        </p>
      </div>
      {pages.map((page) => (
        <Card key={page.slug}>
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
