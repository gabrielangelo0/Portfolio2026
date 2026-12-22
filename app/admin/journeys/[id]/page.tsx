import { notFound } from "next/navigation";
import { getSql } from "@/lib/analytics/db";
import { clickName, productName, sectionName, zoneName } from "@/lib/analytics/labels";
import * as q from "@/lib/analytics/queries";
import { Nav, Setup, when } from "../../ui";

export const dynamic = "force-dynamic";

const LABEL: Record<string, string> = {
  pageview: "Abriu a página", click: "Clicou", scroll: "Rolou até", section: "Leu a seção", engagement: "Tempo ativo",
  error: "Erro", vital: "Desempenho", shot: "Abriu capturas", game_start: "Entrou no carro", zone: "Ficou na zona",
  teleport: "Usou atalho para", secret: "Achou o segredo", position: "Posição do carro",
};

const NAME: Record<string, (id: string) => string> = {
  click: clickName, section: sectionName, shot: productName, zone: zoneName, teleport: zoneName,
};

function detail(props: Record<string, unknown> | null) {
  return Object.entries(props ?? {})
    .filter(([key]) => !["x", "y", "outbound"].includes(key))
    .map(([key, value]) => (key === "ms" ? `${Math.round(Number(value) / 1000)}s` : key === "depth" ? `${value}%` : `${key}: ${value}`))
    .join(" · ");
}

export default async function JourneyPage({ params }: { params: Promise<{ id: string }> }) {
  const sql = getSql();
  if (!sql) return <Setup />;
  const data = await q.journey(sql, (await params).id);
  if (!data) notFound();
  const { visit, events } = data;
  const info = [
    ["Origem", visit.utm_source || visit.referrer || "direto"],
    ["Campanha", [visit.utm_medium, visit.utm_campaign].filter(Boolean).join(" / ")],
    ["Local", [visit.city, visit.region, visit.country].filter(Boolean).join(", ")],
    ["Aparelho", `${visit.device} · ${visit.browser} · ${visit.os}`],
    ["Tela", `${visit.screen_w}×${visit.screen_h}`],
    ["Idioma", visit.lang],
    ["Entrou por", visit.entry_path],
  ];
  const shown = events.filter((e) => e.type !== "position");

  return (
    <>
      <Nav current="/admin/journeys" filters={q.parseFilters({})} show={[]} />
      <section className="adm__card">
        <h2>Visita de {when(visit.started_at)}</h2>
        <dl className="adm__info">
          {info.map(([term, value]) => (
            <div key={term}><dt className="adm__muted">{term}</dt><dd>{value || "—"}</dd></div>
          ))}
        </dl>
      </section>
      <section className="adm__card adm__scroll">
        <h2>Passo a passo</h2>
        <table>
          <thead><tr><th>Hora</th><th>O quê</th><th>Onde</th><th>Detalhe</th></tr></thead>
          <tbody>
            {shown.map((e, i) => (
              <tr key={i}>
                <td>{when(e.at).split(" ").pop()}</td>
                <td>{LABEL[e.type] ?? e.type} {e.name ? (NAME[e.type]?.(e.name) ?? e.name) : ""}</td>
                <td>{e.path}</td>
                <td>{detail(e.props)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
