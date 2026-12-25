export interface LinkSummary {
  slug: string;
  url: string;
  createdAt: string;
  expiresAt: string | null;
  expired: boolean;
  totalClicks: number;
  lastClickedAt: string | null;
}

export interface Breakdown {
  label: string;
  clicks: number;
}

export interface LinkStats extends LinkSummary {
  clicksByDay: { date: string; clicks: number }[];
  byDevice: Breakdown[];
  byBrowser: Breakdown[];
  byReferrer: Breakdown[];
  recentClicks: {
    at: string;
    referrer: string;
    device: string;
    browser: string;
    ipHash: string;
  }[];
}
