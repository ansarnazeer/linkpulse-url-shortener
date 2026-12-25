import express, { type Express, type Request } from "express";
import { buildStats, hashIp, isExpired, parseBrowser, parseDevice, referrerHost, summarize } from "./analytics.js";
import { generateSlug, validateCustomSlug, validateUrl } from "./slug.js";
import type { LinkStore } from "./store.js";
import type { Click, Link } from "./types.js";

const CREATE_LIMIT = 30; // link creations per IP per hour
const WINDOW_MS = 60 * 60 * 1000;

export function createApp(store: LinkStore): Express {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "16kb" }));

  // Minimal CORS for the Vite dev client (different port). In production the
  // client is served same-origin or behind a proxy, so this stays permissive
  // only for GET/POST/DELETE JSON calls and carries no credentials.
  app.use((req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,DELETE,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    if (req.method === "OPTIONS") return res.sendStatus(204);
    next();
  });

  const creations = new Map<string, number[]>();
  function rateLimited(req: Request): boolean {
    const key = hashIp(req.ip ?? "unknown");
    const now = Date.now();
    const recent = (creations.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
    recent.push(now);
    creations.set(key, recent);
    return recent.length > CREATE_LIMIT;
  }

  app.get("/health", (_req, res) => res.json({ ok: true, service: "linkpulse" }));

  app.post("/api/links", (req, res) => {
    if (rateLimited(req)) {
      return res.status(429).json({ error: "Too many links created. Try again in an hour." });
    }
    const { url, customSlug, expiresInDays } = req.body ?? {};
    const checked = validateUrl(url);
    if ("error" in checked) return res.status(400).json({ error: checked.error });

    let slug: string;
    if (customSlug !== undefined && customSlug !== "") {
      const problem = validateCustomSlug(customSlug);
      if (problem) return res.status(400).json({ error: problem });
      if (store.has(customSlug)) return res.status(409).json({ error: "That slug is already taken." });
      slug = customSlug;
    } else {
      // Retry on the (rare) random collision instead of failing the request.
      slug = generateSlug();
      for (let attempt = 0; store.has(slug) && attempt < 5; attempt++) slug = generateSlug();
      if (store.has(slug)) return res.status(500).json({ error: "Could not generate a unique slug. Try again." });
    }

    let expiresAt: string | null = null;
    if (expiresInDays !== undefined && expiresInDays !== null && expiresInDays !== "") {
      const days = Number(expiresInDays);
      if (!Number.isFinite(days) || days <= 0 || days > 3650) {
        return res.status(400).json({ error: "Expiry must be between 1 and 3650 days." });
      }
      expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
    }

    const link: Link = {
      slug,
      url: checked.url,
      createdAt: new Date().toISOString(),
      expiresAt,
      clicks: [],
    };
    store.put(link);
    return res.status(201).json(summarize(link));
  });

  app.get("/api/links", (_req, res) => {
    const links = store
      .all()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(summarize);
    res.json({ links });
  });

  app.get("/api/links/:slug/stats", (req, res) => {
    const link = store.get(req.params.slug);
    if (!link) return res.status(404).json({ error: "Link not found." });
    return res.json(buildStats(link));
  });

  app.delete("/api/links/:slug", (req, res) => {
    if (!store.delete(req.params.slug)) return res.status(404).json({ error: "Link not found." });
    return res.sendStatus(204);
  });

  /**
   * Demo seed: creates clearly-labelled sample links with synthetic clicks so
   * the dashboard can be explored without waiting for real traffic.
   * Synthetic data only — never mixed into real links.
   */
  app.post("/api/demo/seed", (_req, res) => {
    const samples: { slug: string; url: string }[] = [
      { slug: "demo-portfolio", url: "https://example.com/portfolio" },
      { slug: "demo-resume", url: "https://example.com/resume" },
    ];
    const devices: Click["device"][] = ["mobile", "desktop", "mobile", "tablet", "desktop"];
    const browsers = ["Chrome", "Safari", "Chrome", "Firefox", "Edge"];
    const referrers = ["linkedin.com", "direct", "github.com", "direct", "instagram.com"];
    const created: string[] = [];

    for (const sample of samples) {
      if (store.has(sample.slug)) continue;
      const clicks: Click[] = [];
      for (let day = 13; day >= 0; day--) {
        const count = (day * 7 + sample.slug.length) % 6; // deterministic, no fake "live" numbers
        for (let i = 0; i < count; i++) {
          const at = new Date(Date.now() - day * 86400000 - i * 3600000);
          clicks.push({
            at: at.toISOString(),
            referrer: referrers[(day + i) % referrers.length],
            device: devices[(day + i) % devices.length],
            browser: browsers[(day + i) % browsers.length],
            ipHash: "demo-synthetic",
          });
        }
      }
      clicks.sort((a, b) => a.at.localeCompare(b.at));
      store.put({
        slug: sample.slug,
        url: sample.url,
        createdAt: new Date(Date.now() - 14 * 86400000).toISOString(),
        expiresAt: null,
        clicks,
      });
      created.push(sample.slug);
    }
    res.status(201).json({ created, note: "Synthetic demo data" });
  });

  // The redirect itself. Registered last so /api and /health win.
  app.get("/:slug", (req, res) => {
    const link = store.get(req.params.slug);
    if (!link) return res.status(404).json({ error: "Link not found." });
    if (isExpired(link)) return res.status(410).json({ error: "This link has expired." });

    const ua = req.get("user-agent") ?? "";
    link.clicks.push({
      at: new Date().toISOString(),
      referrer: referrerHost(req.get("referer")),
      device: parseDevice(ua),
      browser: parseBrowser(ua),
      ipHash: hashIp(req.ip ?? "unknown"),
    });
    store.put(link);
    // 302 (not 301) so browsers re-check with us and every click is counted.
    return res.redirect(302, link.url);
  });

  return app;
}
