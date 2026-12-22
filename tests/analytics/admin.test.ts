import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { middleware } from "../../middleware";
import { closeSql, ensureSchema, getSql, type Sql } from "../../lib/analytics/db";
import * as q from "../../lib/analytics/queries";

const auth = (value?: string) =>
  middleware(new NextRequest("http://localhost/admin", { headers: value ? { authorization: value } : {} }));
const basic = (pass: string) => `Basic ${Buffer.from(`x:${pass}`).toString("base64")}`;

test("senha do painel", () => {
  delete process.env.ADMIN_PASSWORD;
  assert.equal(auth(basic("")).status, 503);
  process.env.ADMIN_PASSWORD = "segredo:com:dois-pontos";
  assert.equal(auth().status, 401);
  assert.match(auth().headers.get("www-authenticate")!, /^Basic/);
  assert.equal(auth(basic("errada")).status, 401);
  assert.equal(auth("Basic %%%").status, 401);
  assert.equal(auth(basic("segredo:com:dois-pontos")).status, 200);
});

let sql: Sql;
before(async () => {
  process.env.DATABASE_URL = "postgres://postgres@127.0.0.1:54329/metrics_test";
  sql = getSql()!;
  await sql`drop table if exists events, visits`;
  await closeSql();
  sql = getSql()!;
  await ensureSchema(sql);
});
after(closeSql);

test("banco vazio devolve zeros", async () => {
  const f = q.parseFilters({});
  assert.equal(f.days, 30);
  const o = await q.overview(sql, f);
  assert.deepEqual(
    [o.visitors, o.visits, o.avgDurationMs, o.bounceRate, o.previous.visits],
    [0, 0, 0, 0, 0],
  );
  assert.equal(o.daily.length, 30);
  assert.deepEqual(await q.clickRanking(sql, f), []);
  assert.deepEqual((await q.health(sql, f)).vitals, []);
});

test("números com dados semeados", async () => {
  await sql`insert into visits (id, visitor, device, referrer, country) values
    ('a','v1','desktop','linkedin.com','BR'), ('b','v1','mobile','','BR'), ('c','v2','mobile','','US')`;
  const ev = (visit_id: string, type: string, name: string | null, props: object) => ({ visit_id, type, name, path: type === "zone" || type === "position" ? "/drive" : "/", at: new Date(), props: sql.json(props as never) });
  await sql`insert into events ${sql([
    ev("a", "pageview", null, {}), ev("a", "click", "email", { x: 0.5, y: 0.2 }), ev("a", "engagement", null, { ms: 4000 }),
    ev("b", "pageview", null, {}), ev("b", "engagement", null, { ms: 20000 }),
    ev("c", "pageview", null, {}), ev("c", "zone", "about", { ms: 3000 }), ev("c", "position", null, { x: 1, z: 2 }),
    ev("c", "vital", "LCP", { value: 1200 }),
  ] as never)}`;
  const f = q.parseFilters({ days: "7" });
  const o = await q.overview(sql, f);
  assert.deepEqual([o.visitors, o.visits, o.avgDurationMs], [2, 3, 8000]);
  assert.equal(Math.round(o.bounceRate * 100), 33);
  assert.equal(o.daily.at(-1)!.visits, 3);
  assert.deepEqual(await q.clickRanking(sql, f), [{ label: "email", count: 1 }]);
  assert.deepEqual(await q.clickPoints(sql, f), [{ x: 0.5, y: 0.2 }]);
  assert.deepEqual(await q.zoneStats(sql, f), [{ id: "about", visits: 1, totalMs: 3000 }]);
  assert.deepEqual(await q.positions(sql, f), [{ x: 1, z: 2 }]);
  assert.equal((await q.health(sql, f)).vitals[0].p75, 1200);
  assert.equal((await q.breakdown(sql, f, "country"))[0].count, 2);
  assert.equal((await q.overview(sql, q.parseFilters({ device: "mobile" }))).visits, 2);
  assert.equal((await q.journeys(sql, f, 1)).length, 3);
  assert.equal((await q.journey(sql, "a"))!.events.length, 3);
  assert.equal(await q.journey(sql, "nao-existe"), null);
  assert.equal((await q.exportRows(sql, f)).length, 9);
});

test("linha antiga com ms inválido não derruba o painel; filtro de página vale para o tempo", async () => {
  await sql`insert into visits (id, visitor, device) values ('d','v3','desktop')`;
  const ev = (type: string, path: string, props: object) => ({ visit_id: "d", type, path, at: new Date(), props: sql.json(props as never) });
  await sql`insert into events ${sql([
    ev("pageview", "/", {}), ev("engagement", "/", { ms: "abc" }),
    ev("engagement", "/drive", { ms: 300000 }),
  ] as never)}`;
  const all = q.parseFilters({});
  await q.overview(sql, all);
  await q.journeys(sql, all, 1);
  const home = await q.overview(sql, q.parseFilters({ path: "/", device: "desktop" }));
  assert.equal(home.avgDurationMs, 2000);
});

test("continuação da mesma estadia na zona não conta como nova entrada", async () => {
  await sql`insert into events ${sql([
    { visit_id: "c", type: "zone", name: "about", path: "/drive", at: new Date(), props: sql.json({ ms: 1000, cont: true }) },
  ] as never)}`;
  assert.deepEqual(await q.zoneStats(sql, q.parseFilters({})), [{ id: "about", visits: 1, totalMs: 4000 }]);
});
