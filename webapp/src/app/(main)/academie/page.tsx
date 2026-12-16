"use client";

import { Fragment, useEffect, useState } from "react";

import { FileText } from "lucide-react";

import {
  ACADEMY_SLUGS,
  type AcademyAttachment,
  type AcademyPage,
  type AcademySlug,
  fetchAcademyPage,
  formatFileSize,
} from "@/lib/api/academy";

const FALLBACK_TITLES: Record<AcademySlug, string> = {
  guide: "Guide",
  tutoriel: "Tutoriel",
  encyclopedie: "Encyclopédie",
};

/**
 * One place for every help page, as the association asked: the guide, the
 * tutorial and the encyclopedia follow each other, with their documents.
 */
export default function HelpPage() {
  const [pages, setPages] = useState<Partial<Record<AcademySlug, AcademyPage | null>>>({});

  useEffect(() => {
    for (const slug of ACADEMY_SLUGS) {
      fetchAcademyPage(slug)
        .then((page) => setPages((current) => ({ ...current, [slug]: page })))
        .catch(() => setPages((current) => ({ ...current, [slug]: null })));
    }
  }, []);

  // The old /academie/guide links land here with a hash: scroll once loaded.
  const loaded = ACADEMY_SLUGS.every((slug) => pages[slug] !== undefined);
  useEffect(() => {
    if (!loaded || !window.location.hash) return;
    document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }, [loaded]);

  return (
    <div className="@container/main flex max-w-3xl flex-col gap-8">
      <div className="space-y-3">
        <h1 className="font-semibold text-2xl">Pour vous aider</h1>
        <p className="text-muted-foreground">
          Le guide pour bien démarrer, le tutoriel pas à pas et l'encyclopédie des plantes. Les documents s'ouvrent dans
          un nouvel onglet.
        </p>
        <nav aria-label="Rubriques" className="flex flex-wrap gap-2">
          {ACADEMY_SLUGS.map((slug) => (
            <a
              key={slug}
              href={`#${slug}`}
              className="rounded-full border px-4 py-2 font-medium text-sm hover:bg-muted focus-visible:outline-2"
            >
              {pages[slug]?.title || FALLBACK_TITLES[slug]}
            </a>
          ))}
        </nav>
      </div>

      {ACADEMY_SLUGS.map((slug) => (
        <HelpSection key={slug} slug={slug} page={pages[slug]} />
      ))}
    </div>
  );
}

function HelpSection({ slug, page }: { slug: AcademySlug; page: AcademyPage | null | undefined }) {
  const paragraphs = (page?.body ?? "")
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean);
  const attachments = page?.attachments ?? [];

  return (
    <section id={slug} aria-labelledby={`${slug}-titre`} className="scroll-mt-20 space-y-4 border-t pt-6">
      <h2 id={`${slug}-titre`} className="font-semibold text-xl">
        {page?.title || FALLBACK_TITLES[slug]}
      </h2>
      {page === undefined && <p className="text-muted-foreground text-sm">Chargement…</p>}
      {page !== undefined && paragraphs.length === 0 && attachments.length === 0 && (
        <p className="text-muted-foreground text-sm">Le contenu sera ajouté par l'association.</p>
      )}
      {paragraphs.map((paragraph) => (
        <p key={paragraph.slice(0, 80)} className="whitespace-pre-wrap leading-7">
          <Linkified text={paragraph} />
        </p>
      ))}
      {attachments.length > 0 && (
        <div className="space-y-2">
          <h3 className="font-medium">Documents</h3>
          <ul className="divide-y rounded-xl border">
            {attachments.map((attachment) => (
              <AttachmentLink key={attachment.id} attachment={attachment} />
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function AttachmentLink({ attachment }: { attachment: AcademyAttachment }) {
  const extension = attachment.name.split(".").pop()?.toUpperCase();
  const details = [extension, formatFileSize(attachment.size)].filter(Boolean).join(" · ");
  return (
    <li>
      <a
        href={attachment.url}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center gap-3 px-4 py-3 hover:bg-muted focus-visible:outline-2"
      >
        <FileText aria-hidden="true" className="size-5 shrink-0 text-link" />
        <span className="min-w-0 flex-1">
          <span className="block break-words font-medium underline-offset-4 hover:underline">{attachment.name}</span>
          {details && <span className="block text-muted-foreground text-sm">{details}</span>}
        </span>
        <span className="sr-only">(s'ouvre dans un nouvel onglet)</span>
      </a>
    </li>
  );
}

/** The association pastes links in its texts: make them clickable. */
function Linkified({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s)]+)/g);
  return parts.map((part, index) => {
    if (!/^https?:\/\//.test(part)) {
      // biome-ignore lint/suspicious/noArrayIndexKey: parts of one fixed string
      return <Fragment key={index}>{part}</Fragment>;
    }
    // "voir https://repousse.fr/guide." : the full stop ends the sentence, not the address.
    const url = part.replace(/[.,;:!?»"']+$/, "");
    return (
      // biome-ignore lint/suspicious/noArrayIndexKey: parts of one fixed string
      <Fragment key={index}>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          // The brand colour is a light yellow-green: too pale for text on white.
          className="break-all text-link underline underline-offset-4"
        >
          {url}
        </a>
        {part.slice(url.length)}
      </Fragment>
    );
  });
}
