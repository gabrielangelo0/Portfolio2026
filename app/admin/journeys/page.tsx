import { getSql } from "@/lib/analytics/db";
import * as q from "@/lib/analytics/queries";
import { duration, Nav, Setup, when, type SearchParams } from "../ui";

export const dynamic = "force-dynamic";

export default async function JourneysPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const filters = q.parseFilters(params);
  const page = Math.max(1, Math.floor(Number(params.page)) || 1);
  const sql = getSql();
  if (!sql) return <Setup />;
  const rows = await q.journeys(sql, filters, page);
  const link = (n: number) =>
    "?" + new URLSearchParams(Object.entries({ ...filters, page: n }).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)]));

  return (
    <>
      <Nav current="/admin/journeys" filters={filters} />
      <section className="adm__card adm__scroll">
        <h2>Visitas, da mais recente para a mais antiga</h2>
        {rows.length === 0 ? (
          <p className="adm__muted">Sem visitas no período.</p>
        ) : (
          <table>
            <thead><tr><th>Quando</th><th>Origem</th><th>Local</th><th>Aparelho</th><th>Cliques</th><th>Tempo ativo</th></tr></thead>
            <tbody>
              {rows.map((v) => (
                <tr key={v.id}>
                  <td><a href={`/admin/journeys/${v.id}`}>{when(v.startedAt)}</a></td>
                  <td>{v.utmSource || v.referrer || "direto"}</td>
                  <td>{[v.city, v.country].filter(Boolean).join(", ") || "—"}</td>
                  <td>{v.device} · {v.browser} · {v.os}</td>
                  <td>{v.clicks}</td>
                  <td>{duration(v.ms)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <div className="adm__group">
        {page > 1 && <a className="adm__chip" href={link(page - 1)}>← Mais recentes</a>}
        {rows.length === q.PAGE_SIZE && <a className="adm__chip" href={link(page + 1)}>Mais antigas →</a>}
      </div>
    </>
  );
}
