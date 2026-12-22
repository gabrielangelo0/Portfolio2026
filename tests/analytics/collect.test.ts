import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { POST } from "../../app/api/collect/route";
import { closeSql, ensureSchema, getSql } from "../../lib/analytics/db";

const URL_DB = "postgres://postgres@127.0.0.1:54329/metrics_test";
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36";
const body = (visitId = "visit-0000-0001", events = 2) =>
  JSON.stringify({
    visitId,
    context: { referrer: "https://www.linkedin.com/x", utmSource: "cv", utmMedium: "", utmCampaign: "", screenW: 1440, screenH: 900, lang: "pt-BR" },
    events: Array.from({ length: events }, (_, i) => ({ type: i ? "click" : "pageview", path: "/", name: i ? "email" : undefined, props: i ? { x: 0.5, y: 0.1 } : undefined, at: Date.now() })),
  });
const send = (payload: string, headers: Record<string, string> = {}) =>
  POST(new Request("http://localhost:3000/api/collect", {
    method: "POST",
    body: payload,
    headers: { host: "localhost:3000", origin: "http://localhost:3000", "user-agent": UA, "x-forwarded-for": "203.0.113.9", "x-vercel-ip-country": "BR", "x-vercel-ip-city": "S%C3%A3o%20Paulo", ...headers },
  }));

before(async () => {
  process.env.DATABASE_URL = URL_DB;
  process.env.ANALYTICS_SECRET = "test";
  const sql = getSql()!;
  await sql`drop table if exists events, visits`;
  await closeSql();
});
after(closeSql);

test("grava visita e eventos, sem duplicar no reenvio", async () => {
  assert.equal((await send(body())).status, 204);
  assert.equal((await send(body())).status, 204);
  const sql = getSql()!;
  const visits = await sql`select * from visits`;
  assert.equal(visits.length, 1);
  assert.equal(visits[0].city, "São Paulo");
  assert.equal(visits[0].referrer, "linkedin.com");
  assert.ok(!JSON.stringify(visits[0]).includes("203"+".0.113.9"));
  const [{ n }] = await sql`select count(*)::int as n from events`;
  assert.equal(n, 4);
  const [click] = await sql`select props->>'x' as x from events where type = 'click' limit 1`;
  assert.equal(click.x, "0.5");
});

test("recusas", async () => {
  assert.equal((await send(body(), { origin: "https://evil.example" })).status, 403);
  assert.equal((await send("x".repeat(70_000))).status, 413);
  assert.equal((await send("{")).status, 400);
});

test("bot não é gravado", async () => {
  assert.equal((await send(body("visit-bot-00001"), { "user-agent": "Googlebot/2.1" })).status, 204);
  const rows = await getSql()!`select 1 from visits where id = 'visit-bot-00001'`;
  assert.equal(rows.length, 0);
});

test("sem banco ou com banco fora do ar responde 204", async () => {
  await closeSql();
  delete process.env.DATABASE_URL;
  assert.equal((await send(body())).status, 204);
  process.env.DATABASE_URL = "postgres://postgres@127.0.0.1:1/nada";
  assert.equal((await send(body())).status, 204);
  await closeSql();
  process.env.DATABASE_URL = URL_DB;
  await ensureSchema(getSql()!);
});
