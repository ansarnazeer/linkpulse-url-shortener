import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import type { Server } from "node:http";
import { createApp } from "../src/app.js";
import { MemoryStore } from "../src/store.js";
import { generateSlug, validateUrl } from "../src/slug.js";
import { clicksByDay } from "../src/analytics.js";

let server: Server;
let base: string;

before(async () => {
  server = createApp(new MemoryStore()).listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  if (typeof address !== "object" || !address) throw new Error("no address");
  base = `http://127.0.0.1:${address.port}`;
});

after(() => server.close());

async function post(path: string, body: unknown) {
  return fetch(`${base}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

test("slug generation is base62 and unique enough", () => {
  const seen = new Set(Array.from({ length: 500 }, () => generateSlug()));
  assert.equal(seen.size, 500);
  for (const slug of seen) assert.match(slug, /^[0-9a-zA-Z]{7}$/);
});

test("URL validation blocks non-http schemes", () => {
  assert.ok("error" in validateUrl("javascript:alert(1)"));
  assert.ok("error" in validateUrl("not a url"));
  assert.deepEqual(validateUrl("https://example.com/a?b=1"), { url: "https://example.com/a?b=1" });
});

test("create -> redirect counts a click -> stats reflect it", async () => {
  const created = await post("/api/links", { url: "https://example.com/hello", customSlug: "hello-test" });
  assert.equal(created.status, 201);

  const redirect = await fetch(`${base}/hello-test`, {
    redirect: "manual",
    headers: { "User-Agent": "Mozilla/5.0 (iPhone) AppleWebKit Safari/604.1", Referer: "https://linkedin.com/feed" },
  });
  assert.equal(redirect.status, 302);
  assert.equal(redirect.headers.get("location"), "https://example.com/hello");

  const stats = await (await fetch(`${base}/api/links/hello-test/stats`)).json();
  assert.equal(stats.totalClicks, 1);
  assert.equal(stats.byDevice[0].label, "mobile");
  assert.equal(stats.byReferrer[0].label, "linkedin.com");
  assert.equal(stats.clicksByDay.length, 14);
  assert.equal(stats.recentClicks[0].ipHash.length, 12); // hashed, never raw
});

test("duplicate custom slug is a 409, bad URL is a 400", async () => {
  assert.equal((await post("/api/links", { url: "https://example.com/x", customSlug: "hello-test" })).status, 409);
  assert.equal((await post("/api/links", { url: "ftp://example.com" })).status, 400);
  assert.equal((await post("/api/links", { url: "https://example.com", customSlug: "api" })).status, 400);
});

test("unknown slug 404s and delete removes the link", async () => {
  assert.equal((await fetch(`${base}/nope-nope`, { redirect: "manual" })).status, 404);
  assert.equal((await fetch(`${base}/api/links/hello-test`, { method: "DELETE" })).status, 204);
  assert.equal((await fetch(`${base}/hello-test`, { redirect: "manual" })).status, 404);
});

test("demo seed is synthetic, labelled and idempotent", async () => {
  const first = await (await post("/api/demo/seed", {})).json();
  assert.deepEqual(first.created.sort(), ["demo-portfolio", "demo-resume"]);
  const second = await (await post("/api/demo/seed", {})).json();
  assert.deepEqual(second.created, []);
  const stats = await (await fetch(`${base}/api/links/demo-portfolio/stats`)).json();
  assert.ok(stats.totalClicks > 0);
  assert.equal(stats.recentClicks[0].ipHash, "demo-synthetic");
});

test("clicksByDay zero-fills empty days", () => {
  const series = clicksByDay([], 7, new Date("2026-12-21T10:00:00Z"));
  assert.equal(series.length, 7);
  assert.ok(series.every((d) => d.clicks === 0));
  assert.equal(series[6].date, "2026-12-21");
});
