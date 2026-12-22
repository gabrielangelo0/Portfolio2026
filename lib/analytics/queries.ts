/** Consultas do painel. Tudo parametrizado; dias no fuso de São Paulo. */
import { ensureSchema, type Sql } from "./db";

const TZ = "America/Sao_Paulo";
const PERIODS = [1, 7, 30, 90, 365] as const;
const DEVICES = ["mobile", "tablet", "desktop"] as const;
const DIMENSIONS = ["referrer", "utm_source", "utm_campaign", "country", "city", "device", "browser", "os", "screen", "lang"] as const;
export const PAGE_SIZE = 50;

export type Filters = { days: (typeof PERIODS)[number]; path?: "/" | "/drive"; device?: (typeof DEVICES)[number] };
export type Dimension = (typeof DIMENSIONS)[number];
type Params = Record<string, string | string[] | undefined>;

export function parseFilters(params: Params): Filters {
  const days = PERIODS.find((d) => String(d) === params.days) ?? 30;
  const path = params.path === "/" || params.path === "/drive" ? params.path : undefined;
  const device = DEVICES.find((d) => d === params.device);
  return { days, path, device };
}

/** `props.ms` como número; linha com outro tipo é ignorada em vez de quebrar a consulta. */
const msOf = (sql: Sql) => sql`case when jsonb_typeof(e.props->'ms') = 'number' then (e.props->>'ms')::numeric end`;

/** Visitas do período (`shift` = 1 para o período anterior). "1 dia" é hoje. */
function visitsWhere(sql: Sql, f: Filters, shift = 0) {
  const from = sql`((date_trunc('day', now() at time zone ${TZ}) - make_interval(days => ${f.days - 1 + shift * f.days})) at time zone ${TZ})`;
  const to = sql`((date_trunc('day', now() at time zone ${TZ}) + make_interval(days => ${1 - shift * f.days})) at time zone ${TZ})`;
  return sql`v.started_at >= ${from} and v.started_at < ${to}
    ${f.device ? sql`and v.device = ${f.device}` : sql``}
    ${f.path ? sql`and exists (select 1 from events p where p.visit_id = v.id and p.path = ${f.path})` : sql``}`;
}

/** Eventos dessas visitas, já filtrados por página. */
function eventsWhere(sql: Sql, f: Filters) {
  return sql`from events e join visits v on v.id = e.visit_id
    where ${visitsWhere(sql, f)} ${f.path ? sql`and e.path = ${f.path}` : sql``}`;
}

async function totals(sql: Sql, f: Filters, shift: number) {
  const [row] = await sql`
    with per_visit as (
      select v.id, v.visitor,
        coalesce(sum(${msOf(sql)}) filter (where e.type = 'engagement'), 0) as ms,
        count(*) filter (where e.type = 'pageview') as views,
        count(*) filter (where e.type = 'click') as clicks
      from visits v left join events e on e.visit_id = v.id ${f.path ? sql`and e.path = ${f.path}` : sql``}
      where ${visitsWhere(sql, f, shift)}
      group by v.id
    )
    select count(distinct visitor)::int as visitors, count(*)::int as visits,
      coalesce(avg(ms), 0)::float as "avgDurationMs",
      coalesce(avg((views <= 1 and clicks = 0 and ms < 10000)::int), 0)::float as "bounceRate"
    from per_visit`;
  return row as unknown as { visitors: number; visits: number; avgDurationMs: number; bounceRate: number };
}

export async function overview(sql: Sql, f: Filters) {
  await ensureSchema(sql);
  const daily = await sql<{ day: string; visits: number; visitors: number }[]>`
    with days as (
      select generate_series(
        date_trunc('day', now() at time zone ${TZ}) - make_interval(days => ${f.days - 1}),
        date_trunc('day', now() at time zone ${TZ}), interval '1 day') as day
    )
    select to_char(d.day, 'YYYY-MM-DD') as day, count(v.id)::int as visits, count(distinct v.visitor)::int as visitors
    from days d
    left join visits v on date_trunc('day', v.started_at at time zone ${TZ}) = d.day and ${visitsWhere(sql, f)}
    group by d.day order by d.day`;
  return { ...(await totals(sql, f, 0)), previous: await totals(sql, f, 1), daily: [...daily] };
}

export async function breakdown(sql: Sql, f: Filters, dim: Dimension) {
  if (!DIMENSIONS.includes(dim)) throw new Error("dimensão inválida");
  await ensureSchema(sql);
  const column =
    dim === "screen" ? sql`case when v.screen_w > 0 then v.screen_w || '×' || v.screen_h else '' end` : sql`${sql("v." + dim)}`;
  const rows = await sql<{ label: string; count: number }[]>`
    select coalesce(${column}, '') as label, count(*)::int as count
    from visits v where ${visitsWhere(sql, f)}
    group by 1 order by 2 desc, 1 limit 15`;
  return [...rows];
}

export async function clickRanking(sql: Sql, f: Filters) {
  await ensureSchema(sql);
  const rows = await sql<{ label: string; count: number }[]>`
    select coalesce(e.name, '') as label, count(*)::int as count
    ${eventsWhere(sql, f)} and e.type = 'click' group by 1 order by 2 desc, 1 limit 30`;
  return [...rows];
}

export async function clickPoints(sql: Sql, f: Filters) {
  await ensureSchema(sql);
  const rows = await sql<{ x: number; y: number }[]>`
    select (e.props->>'x')::float as x, (e.props->>'y')::float as y
    ${eventsWhere(sql, { ...f, path: "/" })} and e.type = 'click' and jsonb_typeof(e.props->'x') = 'number'
      and jsonb_typeof(e.props->'y') = 'number'
    order by e.at desc limit 5000`;
  return [...rows];
}

export async function zoneStats(sql: Sql, f: Filters) {
  await ensureSchema(sql);
  const rows = await sql<{ id: string; visits: number; totalMs: number }[]>`
    select e.name as id, (count(*) filter (where e.props->'cont' is null))::int as visits,
      coalesce(sum(${msOf(sql)}), 0)::float as "totalMs"
    ${eventsWhere(sql, { ...f, path: "/drive" })} and e.type = 'zone' group by 1 order by 2 desc, 1`;
  return [...rows];
}

export async function positions(sql: Sql, f: Filters) {
  await ensureSchema(sql);
  const rows = await sql<{ x: number; z: number }[]>`
    select (e.props->>'x')::float as x, (e.props->>'z')::float as z
    ${eventsWhere(sql, { ...f, path: "/drive" })} and e.type = 'position'
      and jsonb_typeof(e.props->'x') = 'number' and jsonb_typeof(e.props->'z') = 'number'
    order by e.at desc limit 20000`;
  return [...rows];
}

/** Contagem de eventos de um tipo por nome (atalhos, segredos, seções…). */
export async function eventCounts(sql: Sql, f: Filters, type: string) {
  await ensureSchema(sql);
  const rows = await sql<{ label: string; count: number; totalMs: number }[]>`
    select coalesce(e.name, '') as label, count(*)::int as count,
      coalesce(sum(${msOf(sql)}), 0)::float as "totalMs"
    ${eventsWhere(sql, f)} and e.type = ${type} group by 1 order by 2 desc, 1 limit 30`;
  return [...rows];
}

/** Quantas visitas chegaram a cada faixa de rolagem da página em texto. */
export async function scrollReach(sql: Sql, f: Filters) {
  await ensureSchema(sql);
  const rows = await sql<{ label: string; count: number }[]>`
    with deepest as (
      select e.visit_id, max(case when jsonb_typeof(e.props->'depth') = 'number' then (e.props->>'depth')::numeric end) as depth
      ${eventsWhere(sql, { ...f, path: "/" })} and e.type = 'scroll' group by 1
    )
    select t.mark || '%' as label, count(d.visit_id)::int as count
    from (values (25), (50), (75), (100)) as t(mark)
    left join deepest d on d.depth >= t.mark
    group by t.mark order by t.mark`;
  return [...rows];
}

export type JourneyRow = {
  id: string; startedAt: Date; referrer: string; utmSource: string; country: string; city: string;
  device: string; browser: string; os: string; events: number; clicks: number; ms: number;
};

export async function journeys(sql: Sql, f: Filters, page: number) {
  await ensureSchema(sql);
  const rows = await sql<JourneyRow[]>`
    select v.id, v.started_at as "startedAt", v.referrer, v.utm_source as "utmSource", v.country, v.city,
      v.device, v.browser, v.os, count(e.id)::int as events,
      (count(e.id) filter (where e.type = 'click'))::int as clicks,
      coalesce(sum(${msOf(sql)}) filter (where e.type = 'engagement'), 0)::float as ms
    from visits v left join events e on e.visit_id = v.id
    where ${visitsWhere(sql, f)}
    group by v.id order by v.started_at desc
    limit ${PAGE_SIZE} offset ${(Math.max(1, Math.floor(page) || 1) - 1) * PAGE_SIZE}`;
  return [...rows];
}

export async function journey(sql: Sql, visitId: string) {
  await ensureSchema(sql);
  const [visit] = await sql`select * from visits where id = ${visitId}`;
  if (!visit) return null;
  const events = await sql<{ at: Date; type: string; path: string; name: string | null; props: Record<string, unknown> | null }[]>`
    select at, type, path, name, props from events where visit_id = ${visitId} order by at, id limit 2000`;
  return { visit, events: [...events] };
}

export async function health(sql: Sql, f: Filters) {
  await ensureSchema(sql);
  const vitals = await sql<{ name: string; median: number; p75: number; samples: number }[]>`
    select e.name,
      percentile_disc(0.5) within group (order by (e.props->>'value')::float) as median,
      percentile_disc(0.75) within group (order by (e.props->>'value')::float) as p75,
      count(*)::int as samples
    ${eventsWhere(sql, f)} and e.type = 'vital' and jsonb_typeof(e.props->'value') = 'number'
    group by e.name order by e.name`;
  const errors = await sql<{ label: string; count: number }[]>`
    select coalesce(e.name, '') as label, count(*)::int as count
    ${eventsWhere(sql, f)} and e.type = 'error' group by 1 order by 2 desc limit 20`;
  return { vitals: [...vitals], errors: [...errors] };
}

export async function exportRows(sql: Sql, f: Filters) {
  await ensureSchema(sql);
  const rows = await sql`
    select e.at, e.type, e.path, e.name, e.props, v.id as visit, v.visitor, v.referrer, v.utm_source,
      v.utm_medium, v.utm_campaign, v.country, v.region, v.city, v.device, v.browser, v.os, v.screen_w,
      v.screen_h, v.lang
    ${eventsWhere(sql, f)} order by e.at desc limit 50000`;
  return [...rows] as Record<string, unknown>[];
}
