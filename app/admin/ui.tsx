/** Peças do painel. */
import { liveToken } from "@/lib/analytics/live";
import type { Filters } from "@/lib/analytics/queries";
import { RankChart, TrendChart } from "./Charts";
import { CountMe } from "./CountMe";
import { Live } from "./Live";

export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const PAGES = [
  ["/admin", "Visão geral"],
  ["/admin/heatmap", "Mapa de calor"],
  ["/admin/world", "Mundo 3D"],
  ["/admin/journeys", "Jornadas"],
  ["/admin/links", "Links"],
] as const;

function query(f: Filters, over: Record<string, string | number | undefined> = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ days: f.days, path: f.path, device: f.device, ...over }))
    if (value !== undefined) params.set(key, String(value));
  return `?${params}`;
}

export function Nav({ current, filters, show = ["days", "path", "device"] }: { current: string; filters: Filters; show?: string[] }) {
  const group = (key: "days" | "path" | "device", options: [string | number | undefined, string][]) =>
    show.includes(key) && (
      <div className="adm__group">
        {options.map(([value, text]) => (
          <a key={text} className="adm__chip" aria-current={filters[key] === value ? "true" : undefined} href={query(filters, { [key]: value })}>
            {text}
          </a>
        ))}
      </div>
    );
  return (
    <header className="adm__header">
      <h1 className="adm__title">Painel de métricas</h1>
      <nav className="adm__tabs">
        {PAGES.map(([href, text]) => (
          <a key={href} className="adm__tab" aria-current={href === current ? "page" : undefined} href={href + query(filters)}>
            {text}
          </a>
        ))}
      </nav>
      <div className="adm__filters">
        {group("days", [[1, "Hoje"], [7, "7 dias"], [30, "30 dias"], [90, "90 dias"], [365, "1 ano"]])}
        {group("path", [[undefined, "Todas"], ["/", "Página"], ["/drive", "3D"]])}
        {group("device", [[undefined, "Todos"], ["desktop", "Computador"], ["mobile", "Celular"], ["tablet", "Tablet"]])}
        {show.length > 0 && <a className="adm__chip" href={"/admin/export" + query(filters)}>Exportar CSV</a>}
        <CountMe />
        {process.env.ANALYTICS_SECRET && <Live token={liveToken(process.env.ANALYTICS_SECRET)} />}
      </div>
    </header>
  );
}

export function Setup() {
  return (
    <div className="adm__card">
      <h2>Banco não configurado</h2>
      <p>
        Defina <code>DATABASE_URL</code> e <code>ANALYTICS_SECRET</code> nas variáveis de ambiente e publique de novo.
      </p>
    </div>
  );
}

export const number = (n: number) => n.toLocaleString("pt-BR");

export function duration(ms: number) {
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}min ${s % 60}s`;
}

export const when = (date: Date) =>
  new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "medium", timeZone: "America/Sao_Paulo" }).format(date);

export function StatTile({ label, value, now, before, lowerIsBetter }: { label: string; value: string; now: number; before: number; lowerIsBetter?: boolean }) {
  const change = before ? Math.round(((now - before) / before) * 100) : null;
  const good = change !== null && (lowerIsBetter ? change < 0 : change > 0);
  return (
    <div className="adm__card">
      <p className="adm__muted">{label}</p>
      <p className="adm__value">{value}</p>
      <p className={change ? (good ? "adm__good" : "adm__bad") : "adm__muted"}>
        {change === null ? "sem base anterior" : `${change > 0 ? "▲" : change < 0 ? "▼" : "="} ${Math.abs(change)}% vs. período anterior`}
      </p>
    </div>
  );
}

export function BarList({ title, rows, format = number, empty = "Sem dados no período." }: { title: string; rows: { label: string; count: number }[]; format?: (n: number) => string; empty?: string }) {
  return (
    <section className="adm__card">
      <h2>{title}</h2>
      {rows.length === 0 ? (
        <p className="adm__muted">{empty}</p>
      ) : (
        <RankChart rows={rows.map((r) => ({ label: r.label || "(não informado)", count: r.count, text: format(r.count) }))} />
      )}
    </section>
  );
}

export function DailyChart({ daily }: { daily: { day: string; visits: number; visitors: number }[] }) {
  const label = (day: string) => day.slice(8) + "/" + day.slice(5, 7);
  return (
    <section className="adm__card">
      <h2>Visitas e visitantes por dia</h2>
      <TrendChart data={daily.map((d) => ({ ...d, day: label(d.day) }))} />
      <details>
        <summary className="adm__muted">Ver em tabela</summary>
        <table>
          <thead><tr><th>Dia</th><th>Visitas</th><th>Visitantes</th></tr></thead>
          <tbody>
            {daily.map((d) => (
              <tr key={d.day}><td>{label(d.day)}</td><td>{d.visits}</td><td>{d.visitors}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}
