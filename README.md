# LinkPulse — short links with click analytics

A full-stack **TypeScript** URL shortener with a click-analytics dashboard.
Create a short link (random or custom slug, optional expiry), share it, and
see who clicked: per-day trend for the last 14 days, device, browser, and
referrer breakdowns, plus recent clicks.

Built as a weekly portfolio project by Mohammed Ansar to close a real skill
gap: every previous project was plain JavaScript, while full-stack internship
listings keep asking for TypeScript and dashboards.

## Features

- **Shorten** any `http(s)` URL — random 7-character base62 slug
  (`crypto.randomInt`, collision-retried) or a custom slug like `/my-resume`
- **Expiry** — optional lifetime in days; expired links return `410 Gone`
- **Redirects that count** — `302` (not `301`, so browsers re-check and every
  click is recorded) with device/browser/referrer parsed per click
- **Privacy-aware analytics** — visitor IPs are stored only as a truncated
  SHA-256 hash; referrers are reduced to the host name
- **Dashboard** — React + TypeScript, hand-rolled SVG bar chart (no chart
  library), breakdown bars, copy/delete, live totals
- **Abuse guards** — only `http/https` destinations (blocks `javascript:` /
  `data:` tricks), reserved slugs, per-IP creation rate limit (30/hour),
  16 KB request-body cap
- **Labelled demo data** — one click seeds two `demo-*` links with
  **synthetic** clicks so the dashboard can be explored; demo data is marked
  as synthetic in the UI and never mixed into real links

## Tech

| Layer | Choice |
|---|---|
| Client | React 18 + Vite + TypeScript (strict) |
| Server | Express 4 + TypeScript (strict, ESM) |
| Storage | JSON file behind a `LinkStore` interface (see Limits) |
| Tests | Node's built-in test runner (`node:test`) via `tsx` |

## Run it

```bash
npm run install:all     # installs server + client dependencies
npm run dev:server      # API on http://localhost:4000
npm run dev:client      # dashboard on http://localhost:5173 (new terminal)
```

Open the dashboard, shorten a URL, copy the short link
(`http://localhost:4000/<slug>` in dev), open it in a browser, then refresh
the dashboard to see the click land in the analytics.

```bash
npm test                # 7 API/unit tests
npm run build           # type-checks and builds server + client
```

Server config via environment: `PORT` (default `4000`), `DATA_FILE`
(default `server/data/links.json`). Client: `VITE_API_BASE` if the API is
hosted on a different origin than the dashboard.

## API

| Method | Route | What it does |
|---|---|---|
| `POST` | `/api/links` | Create `{ url, customSlug?, expiresInDays? }` → `201` |
| `GET` | `/api/links` | List links with click totals |
| `GET` | `/api/links/:slug/stats` | 14-day series + device/browser/referrer breakdowns |
| `DELETE` | `/api/links/:slug` | Delete a link |
| `POST` | `/api/demo/seed` | Seed labelled synthetic demo links (idempotent) |
| `GET` | `/:slug` | Record the click, `302` to the destination |
| `GET` | `/health` | Liveness check |

Errors are JSON with a human-readable `error` field: `400` invalid input,
`404` unknown slug, `409` slug taken, `410` expired, `429` rate-limited.

## Design choices worth explaining

- **Store interface first.** Routes depend on a small `LinkStore` interface;
  the JSON-file implementation (atomic write via temp-file + rename) and the
  in-memory one used in tests are interchangeable. Moving to PostgreSQL means
  writing one new class, not rewriting routes.
- **Types shared by shape, not by package.** Client and server each declare
  the API types; a monorepo shared-types package is the next step if this grew.
- **No chart library.** The bar chart is ~20 lines of SVG — enough for one
  series, and it keeps the bundle honest.
- **302 over 301.** A permanent redirect would be cached by browsers and
  clicks would stop being counted.

## Limits (honest)

- The JSON-file store suits a single server instance. Multiple instances
  would race; that is exactly what the `LinkStore` interface is there to fix
  with a real database.
- No accounts/auth yet — anyone who can reach the API can list and delete
  links. Fine for a local demo, not for public hosting as-is.
- Device/browser detection is a small user-agent heuristic, not a full
  UA-parsing library; unusual agents land in "Other"/"unknown".
- Not deployed. It runs locally with the commands above.

## Explain it in an interview (30 seconds)

"LinkPulse is a TypeScript URL shortener: Express API, React dashboard.
Creating a link validates the URL, generates a collision-checked base62 slug,
and stores it behind a storage interface so the JSON file can be swapped for
Postgres. The redirect route records device, browser, and referrer — with IPs
hashed, never stored raw — and returns a 302 so every click is counted. The
dashboard renders a 14-day click trend and breakdowns from the stats API, and
the whole API is covered by tests that run the real create → redirect → stats
flow."
