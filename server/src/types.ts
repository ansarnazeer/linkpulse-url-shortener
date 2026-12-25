export interface Click {
  at: string; // ISO timestamp
  referrer: string; // host only, or "direct"
  device: "mobile" | "tablet" | "desktop" | "unknown";
  browser: string;
  ipHash: string; // truncated SHA-256 of the IP — raw IPs are never stored
}

export interface Link {
  slug: string;
  url: string;
  createdAt: string;
  expiresAt: string | null;
  clicks: Click[];
}

export interface LinkSummary {
  slug: string;
  url: string;
  createdAt: string;
  expiresAt: string | null;
  expired: boolean;
  totalClicks: number;
  lastClickedAt: string | null;
}

export interface LinkStats extends LinkSummary {
  clicksByDay: { date: string; clicks: number }[];
  byDevice: { label: string; clicks: number }[];
  byBrowser: { label: string; clicks: number }[];
  byReferrer: { label: string; clicks: number }[];
  recentClicks: Click[];
}
