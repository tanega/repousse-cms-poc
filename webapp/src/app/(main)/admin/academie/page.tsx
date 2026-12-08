"use client";

import { useEffect, useState } from "react";

import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { fetchAcademyPages, updateAcademyPage, type AcademyPage } from "@/lib/api/academy";

export default function AdminAcademyPage() {
  const [pages, setPages] = useState<AcademyPage[]>([]);

  useEffect(() => {
    fetchAcademyPages()
      .then(setPages)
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
        <h1 className="font-semibold text-2xl">Académie</h1>
        <p className="mt-1 max-w-2xl text-muted-foreground text-sm">
          Ces trois textes sont ceux que voient les membres. Collez ici le guide, le tutoriel et les fiches.
        </p>
      </div>
      {pages.map((page) => (
        <Card key={page.slug}>
          <CardHeader>
            <CardTitle className="text-base">{page.slug}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <Label htmlFor={`${page.slug}-title`}>Titre</Label>
              <Input id={`${page.slug}-title`} value={page.title} onChange={(event) => change(page.slug, { title: event.target.value })} />
            </div>
            <div>
              <Label htmlFor={`${page.slug}-body`}>Texte</Label>
              <Textarea
                id={`${page.slug}-body`}
                rows={12}
                value={page.body}
                onChange={(event) => change(page.slug, { body: event.target.value })}
              />
            </div>
            <Button type="button" onClick={() => save(page)}>
              Enregistrer
            </Button>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
