const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";

function getHankoToken(): string | undefined {
  if (typeof document === "undefined") return undefined;
  return document.cookie
    .split("; ")
    .find((entry) => entry.startsWith("hanko="))
    ?.split("=")[1];
}

async function authedFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = getHankoToken();
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error ?? `Échec de la requête (${res.status})`);
  }
  return res;
}

export type AcademySlug = "guide" | "tutoriel" | "encyclopedie";

/** The three help pages, in the order members read them. */
export const ACADEMY_SLUGS: AcademySlug[] = ["guide", "tutoriel", "encyclopedie"];

export interface AcademyAttachment {
  id: string;
  page_slug: AcademySlug;
  name: string;
  url: string;
  content_type: string | null;
  size: number | null;
  inserted_at: string;
}

export interface AcademyPage {
  slug: AcademySlug;
  title: string;
  body: string;
  updated_at: string;
  attachments: AcademyAttachment[];
}

export async function fetchAcademyPage(slug: string): Promise<AcademyPage> {
  const res = await authedFetch(`/api/v1/academy/${slug}`);
  const payload = await res.json();
  return payload.data;
}

export async function fetchAcademyPages(): Promise<AcademyPage[]> {
  const res = await authedFetch("/api/v1/admin/academy");
  const payload = await res.json();
  return payload.data;
}

export async function uploadAcademyAttachment(slug: AcademySlug, file: File): Promise<AcademyAttachment> {
  const token = getHankoToken();
  const formData = new FormData();
  formData.append("file", file);
  // No JSON content type here: the browser sets the multipart boundary.
  const res = await fetch(`${API_URL}/api/v1/admin/academy/${slug}/attachments`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    body: formData,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(
      body?.error ??
        (res.status === 413 ? "Fichier trop volumineux (15 Mo maximum)" : `Échec de l'envoi (${res.status})`),
    );
  }
  const payload = await res.json();
  return payload.data;
}

export async function deleteAcademyAttachment(id: string): Promise<void> {
  await authedFetch(`/api/v1/admin/academy/attachments/${id}`, { method: "DELETE" });
}

/** "1,2 Mo", "350 Ko": sizes as people read them. */
export function formatFileSize(bytes: number | null): string | null {
  if (bytes == null) return null;
  if (bytes < 1_000_000) return `${Math.max(1, Math.round(bytes / 1000))} Ko`;
  return `${(bytes / 1_000_000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo`;
}

export async function updateAcademyPage(slug: string, attrs: { title: string; body: string }): Promise<AcademyPage> {
  const res = await authedFetch(`/api/v1/admin/academy/${slug}`, {
    method: "PUT",
    body: JSON.stringify({ page: attrs }),
  });
  const payload = await res.json();
  return payload.data;
}
