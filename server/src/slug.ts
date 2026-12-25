import { randomInt } from "node:crypto";

const ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** Random base62 slug. crypto.randomInt avoids modulo bias. */
export function generateSlug(length = 7): string {
  let slug = "";
  for (let i = 0; i < length; i++) slug += ALPHABET[randomInt(ALPHABET.length)];
  return slug;
}

const CUSTOM_SLUG = /^[a-zA-Z0-9][a-zA-Z0-9-_]{2,39}$/;
// Words that would collide with API / app routes.
export const RESERVED = new Set(["api", "health", "favicon.ico", "robots.txt", "assets"]);

export function validateCustomSlug(slug: unknown): string | null {
  if (typeof slug !== "string" || !CUSTOM_SLUG.test(slug)) {
    return "Custom slug must be 3-40 characters: letters, numbers, hyphens, underscores.";
  }
  if (RESERVED.has(slug.toLowerCase())) return "That slug is reserved.";
  return null;
}

/** Only http(s) destinations — blocks javascript:, data:, file: open-redirect tricks. */
export function validateUrl(raw: unknown): { url: string } | { error: string } {
  if (typeof raw !== "string" || raw.trim().length === 0) return { error: "URL is required." };
  let parsed: URL;
  try {
    parsed = new URL(raw.trim());
  } catch {
    return { error: "That is not a valid URL. Include https:// at the start." };
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { error: "Only http:// and https:// URLs can be shortened." };
  }
  if (parsed.hostname.length === 0) return { error: "URL must include a host name." };
  return { url: parsed.toString() };
}
