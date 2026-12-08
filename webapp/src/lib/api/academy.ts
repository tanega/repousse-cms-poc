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

export interface AcademyPage {
  slug: string;
  title: string;
  body: string;
  updated_at: string;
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

export async function updateAcademyPage(slug: string, attrs: { title: string; body: string }): Promise<AcademyPage> {
  const res = await authedFetch(`/api/v1/admin/academy/${slug}`, {
    method: "PUT",
    body: JSON.stringify({ page: attrs }),
  });
  const payload = await res.json();
  return payload.data;
}
