import { getSql } from "@/lib/analytics/db";
import { zoneName as name } from "@/lib/analytics/labels";
import * as q from "@/lib/analytics/queries";
import { trackPointAt } from "@/lib/career";
import { projects } from "@/lib/data";
import { ARENA, HOUSES, RAMPS, START_PAD, ZONE_RADIUS } from "@/lib/world";
import { BarList, duration, Nav, number, Setup, type SearchParams } from "../ui";

export const dynamic = "force-dynamic";

const track = Array.from({ length: 121 }, (_, i) => trackPointAt(i / 120))
  .map((p) => `${p.x},${p.z}`)
  .join(" ");

export default async function WorldPage({ searchParams }: { searchParams: SearchParams }) {
  const filters = { ...q.parseFilters(await searchParams), path: "/drive" as const };
  const sql = getSql();
  if (!sql) return <Setup />;
  const [zones, positions, teleports, secrets, starts, o] = await Promise.all([
    q.zoneStats(sql, filters),
    q.positions(sql, filters),
    q.eventCounts(sql, filters, "teleport"),
    q.eventCounts(sql, filters, "secret"),
    q.eventCounts(sql, filters, "game_start"),
    q.overview(sql, filters),
  ]);

  return (
    <>
      <Nav current="/admin/world" filters={filters} show={["days", "device"]} />
      <p className="adm__muted">
        {number(o.visits)} visitas ao 3D · {number(starts[0]?.count ?? 0)} entraram no carro · {number(positions.length)} posições do carro
      </p>
      <section className="adm__card">
        <h2>Por onde o carro passa (visto de cima)</h2>
        <svg className="adm__world" viewBox={`${-ARENA} ${-ARENA} ${ARENA * 2} ${ARENA * 2}`} role="img" aria-label="Mapa de calor do percurso no mundo 3D">
          <polyline points={track} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth={5} strokeLinecap="round" />
          <circle cx={START_PAD.x} cy={START_PAD.z} r={START_PAD.radius} fill="rgba(255,255,255,0.07)" />
          {HOUSES.map((h, i) => (
            <rect key={i} x={h.position[0] - h.width / 2} y={h.position[2] - h.depth / 2} width={h.width} height={h.depth} fill="rgba(255,255,255,0.1)" />
          ))}
          {RAMPS.map((r, i) => (
            <circle key={i} cx={r.position[0]} cy={r.position[2]} r={2} fill="rgba(255,255,255,0.14)" />
          ))}
          {positions.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.z} r={1.4} fill="#ff7a3d" opacity={0.18} />
          ))}
          {projects.map((p) => {
            const stat = zones.find((z) => z.id === p.id);
            return (
              <g key={p.id}>
                <title>{`${p.title.pt}: ${stat?.visits ?? 0} entradas, ${duration(stat?.totalMs ?? 0)}`}</title>
                <circle cx={p.position[0]} cy={p.position[2]} r={ZONE_RADIUS} fill="transparent" stroke={p.color} strokeWidth={0.5} />
                <text x={p.position[0]} y={p.position[2] - ZONE_RADIUS - 1} textAnchor="middle" fontSize={2.4} fill="#f5f5f7">
                  {p.title.pt} · {stat?.visits ?? 0}
                </text>
              </g>
            );
          })}
        </svg>
      </section>
      <div className="adm__grid">
        <BarList title="Zonas mais visitadas (entradas)" rows={zones.map((z) => ({ label: name(z.id), count: z.visits }))} />
        <BarList title="Tempo total em cada zona" rows={zones.map((z) => ({ label: name(z.id), count: z.totalMs })).sort((a, b) => b.count - a.count)} format={duration} />
        <BarList title="Atalhos usados (lista e mapa)" rows={teleports.map((t) => ({ label: name(t.label), count: t.count }))} />
        <BarList title="Segredos encontrados" rows={secrets} />
      </div>
    </>
  );
}
