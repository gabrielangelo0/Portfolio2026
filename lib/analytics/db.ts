/** Conexão e gravação. Funciona com Neon (produção) e Postgres local. */
import postgres from "postgres";
import type { Batch } from "./types";

export type Sql = postgres.Sql;
export type ServerVisit = {
  visitor: string;
  referrer: string;
  country: string;
  region: string;
  city: string;
  device: string;
  browser: string;
  os: string;
};

let client: Sql | null = null;
let clientUrl = "";
let schema: Promise<void> | null = null;

export function getSql(): Sql | null {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  if (!client || clientUrl !== url) {
    // prepare:false porque o pooler do Neon não guarda statements preparados
    client = postgres(url, { prepare: false, connect_timeout: 5, idle_timeout: 20, max: 5, onnotice: () => {} });
    clientUrl = url;
    schema = null;
  }
  return client;
}

export async function closeSql() {
  await client?.end({ timeout: 1 });
  client = null;
  schema = null;
}

export function ensureSchema(sql: Sql): Promise<void> {
  schema ??= sql
    .unsafe(
      // a trava impede duas instâncias frias de criarem as tabelas ao mesmo tempo
      `select pg_advisory_xact_lock(72901);
       create table if not exists visits (
         id text primary key, visitor text not null,
         started_at timestamptz not null default now(), last_seen_at timestamptz not null default now(),
         entry_path text, referrer text, utm_source text, utm_medium text, utm_campaign text,
         country text, region text, city text, device text, browser text, os text,
         screen_w int, screen_h int, lang text
       );
       create table if not exists events (
         id bigserial primary key,
         visit_id text not null references visits(id) on delete cascade,
         at timestamptz not null, type text not null, path text not null, name text, props jsonb
       );
       create index if not exists events_at on events (at);
       create index if not exists events_visit on events (visit_id);
       create index if not exists visits_started on visits (started_at);`,
    )
    .then(() => undefined)
    .catch((error) => {
      schema = null;
      throw error;
    });
  return schema;
}

export async function saveBatch(sql: Sql, batch: Batch, visit: ServerVisit): Promise<void> {
  await ensureSchema(sql);
  const c = batch.context;
  await sql.begin(async (tx) => {
    const q = tx as unknown as Sql;
    await q`
      insert into visits ${q({
        id: batch.visitId,
        visitor: visit.visitor,
        entry_path: batch.events[0].path,
        referrer: visit.referrer,
        utm_source: c.utmSource,
        utm_medium: c.utmMedium,
        utm_campaign: c.utmCampaign,
        country: visit.country,
        region: visit.region,
        city: visit.city,
        device: visit.device,
        browser: visit.browser,
        os: visit.os,
        screen_w: c.screenW,
        screen_h: c.screenH,
        lang: c.lang,
      })}
      on conflict (id) do update set last_seen_at = now()`;
    await q`
      insert into events ${q(
        batch.events.map((e) => ({
          visit_id: batch.visitId,
          at: new Date(e.at),
          type: e.type,
          path: e.path,
          name: e.name ?? null,
          props: e.props ? q.json(e.props) : null,
        })) as never,
      )}`;
  });
}
