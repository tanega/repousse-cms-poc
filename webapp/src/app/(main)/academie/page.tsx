"use client";

import { Fragment, useEffect, useState } from "react";

import Link from "next/link";

import { FileText, Pencil } from "lucide-react";

import {
  ACADEMY_SLUGS,
  type AcademyAttachment,
  type AcademyPage,
  type AcademySlug,
  fetchAcademyPage,
  formatFileSize,
} from "@/lib/api/academy";
import { hasMinRole } from "@/lib/auth/roles";
import { useCurrentUser } from "@/lib/auth/use-current-user";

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
  const { user } = useCurrentUser();
  const canEdit = user ? hasMinRole(user.role, "admin") : false;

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
        <HelpSection key={slug} slug={slug} page={pages[slug]} canEdit={canEdit} />
      ))}
    </div>
  );
}

function HelpSection({
  slug,
  page,
  canEdit,
}: {
  slug: AcademySlug;
  page: AcademyPage | null | undefined;
  canEdit: boolean;
}) {
  const paragraphs = (page?.body ?? "")
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean);
  const attachments = page?.attachments ?? [];

  return (
    <section id={slug} aria-labelledby={`${slug}-titre`} className="scroll-mt-20 space-y-4 border-t pt-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`${slug}-titre`} className="font-semibold text-xl">
          {page?.title || FALLBACK_TITLES[slug]}
        </h2>
        {/* The text is written in Administration, Pages d'aide: the team looks for it here. */}
        {canEdit && (
          <Link
            href={`/admin/academie#${slug}`}
            className="inline-flex items-center gap-1.5 text-link text-sm underline underline-offset-4"
          >
            <Pencil aria-hidden="true" className="size-4" />
            Modifier
            <span className="sr-only"> {page?.title || FALLBACK_TITLES[slug]}</span>
          </Link>
        )}
      </div>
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

// The association writes links three ways: https://…, www.… and, for a link
// on words (or one pasted from a document), [le guide](https://…).
const LINK = /(\[[^\]\n]+\]\((?:https?:\/\/|www\.)[^\s)]+\)|(?:https?:\/\/|www\.)[^\s)<>]+)/g;
const NAMED_LINK = /^\[([^\]\n]+)\]\(([^\s)]+)\)$/;

/** The association pastes links in its texts: make them clickable. */
function Linkified({ text }: { text: string }) {
  return text.split(LINK).map((part, index) => {
    const named = NAMED_LINK.exec(part);
    if (named) {
      return (
        // biome-ignore lint/suspicious/noArrayIndexKey: parts of one fixed string
        <TextLink key={index} href={named[2]}>
          {named[1]}
        </TextLink>
      );
    }
    if (!/^(https?:\/\/|www\.)/.test(part)) {
      // biome-ignore lint/suspicious/noArrayIndexKey: parts of one fixed string
      return <Fragment key={index}>{part}</Fragment>;
    }
    // "voir https://repousse.fr/guide." : the full stop ends the sentence, not the address.
    const url = part.replace(/[.,;:!?»"']+$/, "");
    return (
      // biome-ignore lint/suspicious/noArrayIndexKey: parts of one fixed string
      <Fragment key={index}>
        <TextLink href={url} address>
          {url}
        </TextLink>
        {part.slice(url.length)}
      </Fragment>
    );
  });
}

function TextLink({ href, address, children }: { href: string; address?: boolean; children: React.ReactNode }) {
  return (
    <a
      href={href.startsWith("www.") ? `https://${href}` : href}
      target="_blank"
      rel="noopener noreferrer"
      // The brand colour is a light yellow-green: too pale for text on white.
      className={`${address ? "break-all" : "break-words"} text-link underline underline-offset-4`}
    >
      {children}
      <span className="sr-only"> (nouvel onglet)</span>
    </a>
  );
}
