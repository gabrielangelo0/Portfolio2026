import { test } from "node:test";
import assert from "node:assert/strict";
import { driveEvents, type Snapshot } from "../../lib/analytics/drive";

const base: Snapshot = { started: false, activeZone: null, zoneSince: 0, teleportNonce: 0, teleportId: null, foundSecrets: [] };

test("largada, zona, atalho e segredo", () => {
  assert.deepEqual(driveEvents(base, { ...base, started: true }, 10), [{ type: "game_start" }]);
  const inside = { ...base, activeZone: "about", zoneSince: 1000 };
  assert.deepEqual(driveEvents(base, inside, 1000), []);
  assert.deepEqual(driveEvents(inside, base, 4500), [{ type: "zone", name: "about", props: { ms: 3500 } }]);
  assert.deepEqual(driveEvents(base, { ...base, teleportNonce: 1, teleportId: "finish" }, 1), [{ type: "teleport", name: "finish" }]);
  assert.deepEqual(driveEvents(base, { ...base, foundSecrets: ["ufo"] }, 1), [{ type: "secret", name: "ufo" }]);
});

test("passagem relâmpago pela zona não conta", () => {
  const inside = { ...base, activeZone: "about", zoneSince: 1000 };
  assert.deepEqual(driveEvents(inside, base, 1100), []);
});

test("trecho depois de esconder a aba é marcado como continuação", () => {
  const inside = { ...base, activeZone: "about", zoneSince: 1000, continued: true };
  assert.deepEqual(driveEvents(inside, base, 3000), [{ type: "zone", name: "about", props: { ms: 2000, cont: true } }]);
});
