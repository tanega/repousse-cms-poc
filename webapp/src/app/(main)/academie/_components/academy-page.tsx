"use client";

import { useEffect, useState } from "react";

import { fetchAcademyPage } from "@/lib/api/academy";

export function AcademyPageView({ slug, fallbackTitle }: { slug: string; fallbackTitle: string }) {
  const [title, setTitle] = useState(fallbackTitle);
  const [body, setBody] = useState<string | null>(null);

  useEffect(() => {
    fetchAcademyPage(slug)
      .then((page) => {
        setTitle(page.title);
        setBody(page.body);
      })
      .catch(() => setBody(""));
  }, [slug]);

  const paragraphs = (body ?? "").split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean);

  return (
    <div className="@container/main flex flex-col gap-6">
      <h1 className="font-semibold text-2xl">{title}</h1>
      {body === null && <p className="text-muted-foreground text-sm">Chargement…</p>}
      {body === "" && <p className="text-muted-foreground text-sm">Le contenu sera ajouté par l'association.</p>}
      {paragraphs.map((paragraph) => (
        <p key={paragraph.slice(0, 80)} className="max-w-3xl whitespace-pre-wrap text-sm leading-6">
          {paragraph}
        </p>
      ))}
    </div>
  );
}
