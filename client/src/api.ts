import type { LinkStats, LinkSummary } from "./types";

// Empty in dev (Vite proxies /api). Set VITE_API_BASE when the API is hosted
// on a different origin than the dashboard.
const BASE = import.meta.env.VITE_API_BASE ?? "";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? `Request failed (${res.status})`);
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

export const api = {
  listLinks: () => request<{ links: LinkSummary[] }>("/api/links"),
  createLink: (input: { url: string; customSlug?: string; expiresInDays?: number }) =>
    request<LinkSummary>("/api/links", { method: "POST", body: JSON.stringify(input) }),
  stats: (slug: string) => request<LinkStats>(`/api/links/${encodeURIComponent(slug)}/stats`),
  deleteLink: (slug: string) =>
    request<void>(`/api/links/${encodeURIComponent(slug)}`, { method: "DELETE" }),
  seedDemo: () =>
    request<{ created: string[] }>("/api/demo/seed", { method: "POST", body: "{}" }),
  // Redirects are served by the API, not Vite. In dev (dashboard on :5173)
  // the short URL must point at the API port; in production both share an
  // origin (or VITE_API_BASE names the API origin).
  shortUrl: (slug: string) => {
    const origin =
      BASE ||
      (window.location.port === "5173" ? "http://localhost:4000" : window.location.origin);
    return `${origin}/${slug}`;
  },
};
