import { getSql } from "@/lib/analytics/db";
import * as q from "@/lib/analytics/queries";
import { Nav, number, Setup, type SearchParams } from "../ui";
import { Heatmap } from "./Heatmap";

export const dynamic = "force-dynamic";

export default async function HeatmapPage({ searchParams }: { searchParams: SearchParams }) {
  const parsed = q.parseFilters(await searchParams);
  // celular e computador têm layouts diferentes: misturar os pontos não diz nada
  const filters = { ...parsed, path: "/" as const, device: parsed.device ?? ("desktop" as const) };
  const sql = getSql();
  if (!sql) return <Setup />;
  const points = await q.clickPoints(sql, filters);

  return (
    <>
      <Nav current="/admin/heatmap" filters={filters} show={["days", "device"]} />
      <p className="adm__muted">{number(points.length)} cliques na página em texto. Role dentro da prévia para ver o resto.</p>
      <Heatmap key={filters.device} points={points} width={filters.device === "desktop" ? 1280 : filters.device === "tablet" ? 768 : 375} />
    </>
  );
}
