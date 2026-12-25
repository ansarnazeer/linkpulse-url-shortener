import { useCallback, useEffect, useState } from "react";
import { api } from "./api";
import type { Breakdown, LinkStats, LinkSummary } from "./types";

function BarChart({ data }: { data: { date: string; clicks: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.clicks));
  const width = 560;
  const height = 140;
  const barWidth = width / data.length;
  return (
    <svg viewBox={`0 0 ${width} ${height + 22}`} className="chart" role="img" aria-label="Clicks per day, last 14 days">
      {data.map((d, i) => {
        const h = (d.clicks / max) * height;
        return (
          <g key={d.date}>
            <rect x={i * barWidth + 3} y={height - h} width={barWidth - 6} height={h} rx={3} className="bar" />
            <text x={i * barWidth + barWidth / 2} y={height - h - 4} textAnchor="middle" className="chart-value">
              {d.clicks || ""}
            </text>
            <text x={i * barWidth + barWidth / 2} y={height + 16} textAnchor="middle" className="chart-label">
              {d.date.slice(8)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function BreakdownList({ title, rows }: { title: string; rows: Breakdown[] }) {
  const max = Math.max(1, ...rows.map((r) => r.clicks));
  return (
    <div className="breakdown">
      <h4>{title}</h4>
      {rows.length === 0 && <p className="muted">No clicks yet.</p>}
      {rows.map((row) => (
        <div className="breakdown-row" key={row.label}>
          <span>{row.label}</span>
          <div className="track">
            <div className="fill" style={{ width: `${(row.clicks / max) * 100}%` }} />
          </div>
          <strong>{row.clicks}</strong>
        </div>
      ))}
    </div>
  );
}

export default function App() {
  const [links, setLinks] = useState<LinkSummary[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [stats, setStats] = useState<LinkStats | null>(null);
  const [url, setUrl] = useState("");
  const [customSlug, setCustomSlug] = useState("");
  const [expiresInDays, setExpiresInDays] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const { links: fresh } = await api.listLinks();
    setLinks(fresh);
    return fresh;
  }, []);

  useEffect(() => {
    refresh().catch((e: Error) => setError(`Could not reach the API. Is the server running? (${e.message})`));
  }, [refresh]);

  useEffect(() => {
    if (!selected) return setStats(null);
    api.stats(selected).then(setStats).catch((e: Error) => setError(e.message));
  }, [selected, links]);

  async function onCreate(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const link = await api.createLink({
        url,
        customSlug: customSlug.trim() || undefined,
        expiresInDays: expiresInDays ? Number(expiresInDays) : undefined,
      });
      setUrl("");
      setCustomSlug("");
      setExpiresInDays("");
      await refresh();
      setSelected(link.slug);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function onSeed() {
    setError(null);
    try {
      await api.seedDemo();
      const fresh = await refresh();
      if (fresh.length) setSelected(fresh[0].slug);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function onDelete(slug: string) {
    await api.deleteLink(slug);
    if (selected === slug) setSelected(null);
    await refresh();
  }

  async function onCopy(slug: string) {
    await navigator.clipboard.writeText(api.shortUrl(slug));
    setCopied(slug);
    setTimeout(() => setCopied(null), 1500);
  }

  const totalClicks = links.reduce((sum, l) => sum + l.totalClicks, 0);

  return (
    <main className="page">
      <header>
        <h1>LinkPulse</h1>
        <p>Short links with honest click analytics — device, browser, referrer, per-day trend.</p>
        <div className="kpis">
          <div><strong>{links.length}</strong><span>links</span></div>
          <div><strong>{totalClicks}</strong><span>total clicks</span></div>
        </div>
      </header>

      <form className="card" onSubmit={onCreate}>
        <label>
          Long URL
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://your-portfolio.example/projects" required />
        </label>
        <div className="row">
          <label>
            Custom slug (optional)
            <input value={customSlug} onChange={(e) => setCustomSlug(e.target.value)} placeholder="my-resume" />
          </label>
          <label>
            Expires in days (optional)
            <input type="number" min={1} max={3650} value={expiresInDays} onChange={(e) => setExpiresInDays(e.target.value)} placeholder="never" />
          </label>
        </div>
        {error && <p className="error">{error}</p>}
        <button type="submit" disabled={busy}>{busy ? "Creating…" : "Shorten link"}</button>
      </form>

      {links.length === 0 ? (
        <section className="card empty">
          <p>No links yet. Shorten one above, or load labelled synthetic demo data to see the dashboard.</p>
          <button onClick={onSeed}>Load demo data (synthetic)</button>
        </section>
      ) : (
        <section className="card">
          <h2>Your links</h2>
          <ul className="links">
            {links.map((link) => (
              <li key={link.slug} className={selected === link.slug ? "active" : ""}>
                <button className="link-main" onClick={() => setSelected(link.slug)}>
                  <strong>/{link.slug}</strong>
                  <span className="muted">{link.url}</span>
                  <span className="muted">
                    {link.totalClicks} clicks{link.expired ? " · expired" : ""}
                    {link.slug.startsWith("demo-") ? " · synthetic demo" : ""}
                  </span>
                </button>
                <button onClick={() => onCopy(link.slug)}>{copied === link.slug ? "Copied" : "Copy"}</button>
                <button className="danger" onClick={() => onDelete(link.slug)}>Delete</button>
              </li>
            ))}
          </ul>
          <button className="ghost" onClick={onSeed}>Add synthetic demo data</button>
        </section>
      )}

      {stats && (
        <section className="card">
          <h2>Analytics for /{stats.slug}</h2>
          <p className="muted">
            {stats.totalClicks} clicks · created {new Date(stats.createdAt).toLocaleDateString()}
            {stats.expiresAt ? ` · expires ${new Date(stats.expiresAt).toLocaleDateString()}` : " · never expires"}
          </p>
          <h4>Clicks per day (last 14 days)</h4>
          <BarChart data={stats.clicksByDay} />
          <div className="grid">
            <BreakdownList title="Device" rows={stats.byDevice} />
            <BreakdownList title="Browser" rows={stats.byBrowser} />
            <BreakdownList title="Referrer" rows={stats.byReferrer} />
          </div>
          {stats.recentClicks.length > 0 && (
            <>
              <h4>Recent clicks</h4>
              <table>
                <thead>
                  <tr><th>When</th><th>Device</th><th>Browser</th><th>Referrer</th></tr>
                </thead>
                <tbody>
                  {stats.recentClicks.slice(0, 8).map((click, i) => (
                    <tr key={`${click.at}-${i}`}>
                      <td>{new Date(click.at).toLocaleString()}</td>
                      <td>{click.device}</td>
                      <td>{click.browser}</td>
                      <td>{click.referrer}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </section>
      )}
    </main>
  );
}
