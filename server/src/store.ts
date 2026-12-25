import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { Link } from "./types.js";

/**
 * Storage behind a small interface so the JSON-file implementation can be
 * swapped for PostgreSQL/MongoDB without touching the routes.
 * The JSON store is fine for a single-instance demo; it is NOT safe for
 * multiple server instances writing at once (see README "Limits").
 */
export interface LinkStore {
  get(slug: string): Link | undefined;
  has(slug: string): boolean;
  put(link: Link): void;
  delete(slug: string): boolean;
  all(): Link[];
}

export class MemoryStore implements LinkStore {
  private links = new Map<string, Link>();
  get(slug: string) { return this.links.get(slug); }
  has(slug: string) { return this.links.has(slug); }
  put(link: Link) { this.links.set(link.slug, link); }
  delete(slug: string) { return this.links.delete(slug); }
  all() { return [...this.links.values()]; }
}

export class JsonFileStore implements LinkStore {
  private links = new Map<string, Link>();

  constructor(private filePath: string) {
    if (existsSync(filePath)) {
      const raw = JSON.parse(readFileSync(filePath, "utf8")) as Link[];
      for (const link of raw) this.links.set(link.slug, link);
    }
  }

  private persist() {
    mkdirSync(dirname(this.filePath), { recursive: true });
    // Write to a temp file then rename, so a crash mid-write cannot
    // leave a half-written (corrupt) data file behind.
    const tmp = `${this.filePath}.tmp`;
    writeFileSync(tmp, JSON.stringify([...this.links.values()], null, 2));
    renameSync(tmp, this.filePath);
  }

  get(slug: string) { return this.links.get(slug); }
  has(slug: string) { return this.links.has(slug); }
  put(link: Link) { this.links.set(link.slug, link); this.persist(); }
  delete(slug: string) {
    const removed = this.links.delete(slug);
    if (removed) this.persist();
    return removed;
  }
  all() { return [...this.links.values()]; }
}
