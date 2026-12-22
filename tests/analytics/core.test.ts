import { test } from "node:test";
import assert from "node:assert/strict";
import { parseBatch, parseUserAgent, referrerHost, visitorHash } from "../../lib/analytics/core";

const context = { referrer: "", utmSource: "", utmMedium: "", utmCampaign: "", screenW: 390, screenH: 800, lang: "pt-BR" };
const event = { type: "pageview", path: "/", at: Date.now() };
const batch = (over: object = {}, events: object[] = [event]) => ({ visitId: "abcdefgh12345678", context, events, ...over });

test("parseBatch recusa o que é inválido", () => {
  assert.equal(parseBatch(null), null);
  assert.equal(parseBatch(batch({}, Array(51).fill(event))), null);
  assert.equal(parseBatch(batch({}, [{ ...event, type: "hack" }])), null);
  assert.equal(parseBatch(batch({}, [{ ...event, path: "/admin" }])), null);
  assert.equal(parseBatch(batch({ visitId: "x" })), null);
});

test("parseBatch corta strings, limita props e corrige horário", () => {
  const props = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`k${i}`, "v".repeat(1000)]));
  const parsed = parseBatch(batch({}, [{ ...event, name: "n".repeat(1000), props, at: 0 }]))!;
  assert.equal(parsed.events[0].name!.length, 300);
  assert.equal(Object.keys(parsed.events[0].props!).length, 12);
  assert.equal(parsed.events[0].props!.k0.toString().length, 300);
  assert.ok(Date.now() - parsed.events[0].at < 5000);
});

test("parseUserAgent", () => {
  const iphone = parseUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1");
  assert.deepEqual(iphone, { device: "mobile", browser: "Safari", os: "iOS", bot: false });
  const mac = parseUserAgent("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36");
  assert.deepEqual(mac, { device: "desktop", browser: "Chrome", os: "macOS", bot: false });
  assert.equal(parseUserAgent("Mozilla/5.0 (compatible; Googlebot/2.1)").bot, true);
  assert.equal(parseUserAgent("").bot, true);
});

test("referrerHost", () => {
  assert.equal(referrerHost("https://www.linkedin.com/feed", "gabriel.devfly.net"), "linkedin.com");
  assert.equal(referrerHost("https://gabriel.devfly.net/drive", "gabriel.devfly.net"), "");
  assert.equal(referrerHost("lixo", "gabriel.devfly.net"), "");
});

test("visitorHash muda por dia e não expõe o IP", () => {
  const a = visitorHash("s", new Date("2026-12-22T10:00:00Z"), "203.0.113.9", "ua");
  assert.equal(a, visitorHash("s", new Date("2026-12-22T23:00:00Z"), "203.0.113.9", "ua"));
  assert.notEqual(a, visitorHash("s", new Date("2026-12-23T10:00:00Z"), "203.0.113.9", "ua"));
  assert.ok(!a.includes("203"+".0.113.9"));
  assert.match(a, /^[0-9a-f]{64}$/);
});

test("props numéricos: só número, dentro de limites", () => {
  const parsed = parseBatch(batch({}, [{ ...event, type: "engagement", props: { ms: "abc", depth: 900, value: 1e308, x: -5000, z: 3 } }]))!;
  assert.deepEqual(parsed.events[0].props, { depth: 100, value: 600000, x: -1000, z: 3 });
});
