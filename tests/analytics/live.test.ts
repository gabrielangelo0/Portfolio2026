import { after, test } from "node:test";
import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
import { closeSql, ensureSchema, getSql } from "../../lib/analytics/db";
import { liveToken, validToken, watchEvents } from "../../lib/analytics/live";

after(closeSql);

test("o bilhete do tempo real vale só com o segredo certo e dentro do prazo", () => {
  const now = Date.now();
  const token = liveToken("segredo", now);
  assert.equal(validToken("segredo", token, now), true);
  assert.equal(validToken("outro", token, now), false);
  assert.equal(validToken("segredo", token, now + 2 * 3_600_000), false);
  assert.equal(validToken("segredo", `${now + 9e9}.${token.split(".")[1]}`, now), false);
  assert.equal(validToken("segredo", "", now), false);
  assert.equal(validToken("segredo", "lixo.ção", now), false);
});

test("avisa só quando chega evento novo e para quando pedem", async () => {
  process.env.DATABASE_URL = "postgres://postgres@127.0.0.1:54329/metrics_test";
  const sql = getSql()!;
  await ensureSchema(sql);
  await sql`insert into visits (id, visitor) values ('live', 'x') on conflict do nothing`;
  const add = () => sql`insert into events (visit_id, at, type, path) values ('live', now(), 'pageview', '/')`;
  let calls = 0;
  const stop = watchEvents(sql, () => calls++, 30);
  await sleep(150);
  assert.equal(calls, 0);
  await add();
  await sleep(150);
  assert.equal(calls, 1);
  stop();
  await add();
  await sleep(150);
  assert.equal(calls, 1);
  await sql`delete from visits where id = 'live'`;
});
