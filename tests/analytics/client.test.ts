import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";

const sent: { visitId: string; events: unknown[] }[] = [];
const memory = () => {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
};
const set = (key: string, value: unknown) => Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });

beforeEach(() => {
  sent.length = 0;
  set("window", { innerWidth: 390, innerHeight: 800, setInterval: () => 0, addEventListener() {} });
  set("document", { referrer: "", addEventListener() {}, visibilityState: "visible" });
  set("location", { pathname: "/", search: "?utm_source=cv" });
  set("navigator", { language: "pt-BR", webdriver: false, sendBeacon: (_: string, b: Blob) => { b.text().then((t) => sent.push(JSON.parse(t))); return true; } });
  set("localStorage", memory());
  set("sessionStorage", memory());
});
const tick = () => new Promise((r) => setTimeout(r, 20));
const load = () => import("../../lib/analytics/client");

test("20 eventos disparam um envio e o visitId se mantém", async () => {
  const { track, flush } = await load();
  for (let i = 0; i < 20; i++) track("click", { name: "a" });
  await tick();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].events.length, 20);
  track("pageview");
  flush();
  await tick();
  assert.equal(sent[1].visitId, sent[0].visitId);
});

test("dono marcado não envia", async () => {
  const { track, flush } = await load();
  localStorage.setItem("portfolio:owner", "1");
  track("pageview");
  flush();
  await tick();
  assert.equal(sent.length, 0);
});

test("dono que pede para ser contado volta a enviar, mas robô de teste continua fora", async () => {
  const { track, flush, countsOwner, setCountOwner } = await load();
  localStorage.setItem("portfolio:owner", "1");
  assert.equal(countsOwner(), false);
  setCountOwner(true);
  assert.equal(countsOwner(), true);
  track("pageview");
  flush();
  await tick();
  assert.equal(sent.length, 1);
  (navigator as { webdriver: boolean }).webdriver = true;
  track("pageview");
  flush();
  await tick();
  assert.equal(sent.length, 1);
  (navigator as { webdriver: boolean }).webdriver = false;
  setCountOwner(false);
  track("pageview");
  flush();
  await tick();
  assert.equal(sent.length, 1);
});

test("storage bloqueado não lança erro", async () => {
  const { track, flush } = await load();
  const broken = { getItem() { throw new Error("bloqueado"); }, setItem() { throw new Error("bloqueado"); } };
  set("localStorage", broken);
  set("sessionStorage", broken);
  assert.doesNotThrow(() => { track("pageview"); flush(); });
  await tick();
  assert.equal(sent.length, 1);
});

test("link com nova campanha abre outra visita; o caminho informado é respeitado", async () => {
  const { track, flush } = await load();
  set("location", { pathname: "/", search: "" });
  track("pageview");
  flush();
  set("location", { pathname: "/drive", search: "?utm_source=whatsapp" });
  track("engagement", { path: "/", props: { ms: 1000 } });
  track("pageview");
  flush();
  await tick();
  assert.notEqual(sent[1].visitId, sent[0].visitId);
  assert.equal((sent[1] as never as { context: { utmSource: string } }).context.utmSource, "whatsapp");
  assert.equal((sent[1].events[0] as { path: string }).path, "/");
});
