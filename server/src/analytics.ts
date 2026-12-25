import { createHash } from "node:crypto";
import type { Click, Link, LinkStats, LinkSummary } from "./types.js";

export function hashIp(ip: string): string {
  return createHash("sha256").update(ip).digest("hex").slice(0, 12);
}

export function parseDevice(ua: string): Click["device"] {
  if (/ipad|tablet/i.test(ua)) return "tablet";
  if (/mobi|android|iphone/i.test(ua)) return "mobile";
  if (ua.length === 0) return "unknown";
  return "desktop";
}

export function parseBrowser(ua: string): string {
  if (/edg\//i.test(ua)) return "Edge";
  if (/opr\/|opera/i.test(ua)) return "Opera";
  if (/chrome\//i.test(ua)) return "Chrome";
  if (/firefox\//i.test(ua)) return "Firefox";
  if (/safari\//i.test(ua)) return "Safari";
  return "Other";
}

export function referrerHost(referrer: string | undefined): string {
  if (!referrer) return "direct";
  try {
    return new URL(referrer).hostname || "direct";
  } catch {
    return "direct";
  }
}

export function isExpired(link: Link, now = new Date()): boolean {
  return link.expiresAt !== null && new Date(link.expiresAt) <= now;
}

export function summarize(link: Link): LinkSummary {
  const last = link.clicks.length ? link.clicks[link.clicks.length - 1] : null;
  return {
    slug: link.slug,
    url: link.url,
    createdAt: link.createdAt,
    expiresAt: link.expiresAt,
    expired: isExpired(link),
    totalClicks: link.clicks.length,
    lastClickedAt: last ? last.at : null,
  };
}

function countBy(clicks: Click[], key: (c: Click) => string) {
  const counts = new Map<string, number>();
  for (const click of clicks) counts.set(key(click), (counts.get(key(click)) ?? 0) + 1);
  return [...counts.entries()]
    .map(([label, clicksCount]) => ({ label, clicks: clicksCount }))
    .sort((a, b) => b.clicks - a.clicks);
}

/** Daily click counts for the last `days` days, zero-filled so charts have no gaps. */
export function clicksByDay(clicks: Click[], days = 14, now = new Date()) {
  const buckets = new Map<string, number>();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setUTCDate(d.getUTCDate() - i);
    buckets.set(d.toISOString().slice(0, 10), 0);
  }
  for (const click of clicks) {
    const day = click.at.slice(0, 10);
    if (buckets.has(day)) buckets.set(day, (buckets.get(day) ?? 0) + 1);
  }
  return [...buckets.entries()].map(([date, count]) => ({ date, clicks: count }));
}

export function buildStats(link: Link): LinkStats {
  return {
    ...summarize(link),
    clicksByDay: clicksByDay(link.clicks),
    byDevice: countBy(link.clicks, (c) => c.device),
    byBrowser: countBy(link.clicks, (c) => c.browser),
    byReferrer: countBy(link.clicks, (c) => c.referrer),
    recentClicks: [...link.clicks].reverse().slice(0, 20),
  };
}
