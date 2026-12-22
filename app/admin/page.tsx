import { getSql } from "@/lib/analytics/db";
import { clickName, productName, sectionName } from "@/lib/analytics/labels";
import * as q from "@/lib/analytics/queries";
import { BarList, DailyChart, duration, Nav, number, Setup, StatTile, type SearchParams } from "./ui";

export const dynamic = "force-dynamic";

const VITALS: Record<string, { label: string; good: number; poor: number; format: (v: number) => string }> = {
  LCP: { label: "Maior elemento visível (LCP)", good: 2500, poor: 4000, format: (v) => `${(v / 1000).toFixed(2)} s` },
  CLS: { label: "Saltos de layout (CLS)", good: 0.1, poor: 0.25, format: (v) => v.toFixed(3) },
  TTFB: { label: "Primeiro byte (TTFB)", good: 800, poor: 1800, format: (v) => `${Math.round(v)} ms` },
};

export default async function AdminPage({ searchParams }: { searchParams: SearchParams }) {
  const filters = q.parseFilters(await searchParams);
  const sql = getSql();
  if (!sql) return <Setup />;

  const dims = [
    ["referrer", "Sites de origem (vazio = acesso direto)"],
    ["utm_source", "Campanhas: origem (UTM)"],
    ["utm_campaign", "Campanhas: nome (UTM)"],
    ["country", "Países"],
    ["city", "Cidades"],
    ["device", "Aparelhos"],
    ["browser", "Navegadores"],
    ["os", "Sistemas"],
    ["screen", "Tamanhos de tela"],
    ["lang", "Idiomas do navegador"],
  ] as const;
  const [o, breakdowns, clicks, sections, scroll, shots, health] = await Promise.all([
    q.overview(sql, filters),
    Promise.all(dims.map(([dim]) => q.breakdown(sql, filters, dim))),
    q.clickRanking(sql, filters),
    q.eventCounts(sql, filters, "section"),
    q.scrollReach(sql, filters),
    q.eventCounts(sql, filters, "shot"),
    q.health(sql, filters),
  ]);

  return (
    <>
      <Nav current="/admin" filters={filters} />
      <div className="adm__tiles">
        <StatTile label="Visitantes" value={number(o.visitors)} now={o.visitors} before={o.previous.visitors} />
        <StatTile label="Visitas" value={number(o.visits)} now={o.visits} before={o.previous.visits} />
        <StatTile label="Tempo ativo médio" value={duration(o.avgDurationMs)} now={o.avgDurationMs} before={o.previous.avgDurationMs} />
        <StatTile label="Rejeição" value={`${Math.round(o.bounceRate * 100)}%`} now={o.bounceRate} before={o.previous.bounceRate} lowerIsBetter />
      </div>
      <DailyChart daily={o.daily} />

      <h2 className="adm__heading">O que as pessoas fazem</h2>
      <div className="adm__grid">
        <BarList title="Cliques mais frequentes" rows={clicks.map((c) => ({ ...c, label: clickName(c.label) }))} />
        <BarList title="Tempo por seção da página" rows={sections.map((s) => ({ label: sectionName(s.label), count: s.totalMs }))} format={duration} />
        <BarList title="Rolagem: visitas que chegaram até" rows={scroll.some((r) => r.count) ? scroll : []} />
        <BarList title="Capturas de tela abertas" rows={shots.map((s) => ({ ...s, label: productName(s.label) }))} />
      </div>

      <h2 className="adm__heading">De onde vêm</h2>
      <div className="adm__grid">
        {dims.map(([dim, title], i) => (
          <BarList key={dim} title={title} rows={breakdowns[i]} />
        ))}
      </div>

      <h2 className="adm__heading">Desempenho e erros</h2>
      <div className="adm__grid">
        <section className="adm__card">
          <h2>Carregamento (75% das visitas ficam até)</h2>
          {health.vitals.length === 0 ? (
            <p className="adm__muted">Sem dados no período.</p>
          ) : (
            <table>
              <thead><tr><th>Métrica</th><th>Mediana</th><th>75%</th><th>Avaliação</th></tr></thead>
              <tbody>
                {health.vitals.filter((v) => VITALS[v.name]).map((v) => {
                  const rule = VITALS[v.name];
                  const [text, tone] = v.p75 <= rule.good ? ["✓ bom", "adm__good"] : v.p75 <= rule.poor ? ["! atenção", "adm__warn"] : ["✕ ruim", "adm__bad"];
                  return (
                    <tr key={v.name}><td>{rule.label}</td><td>{rule.format(v.median)}</td><td>{rule.format(v.p75)}</td><td className={tone}>{text}</td></tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>
        <BarList title="Erros de JavaScript" rows={health.errors} empty="Nenhum erro no período." />
      </div>
    </>
  );
}
