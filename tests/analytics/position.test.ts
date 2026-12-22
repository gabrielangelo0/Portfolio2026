import { test } from "node:test";
import assert from "node:assert/strict";
import { fromColumn, toColumn } from "../../lib/analytics/position";

test("o mesmo ponto da coluna cai no mesmo lugar em telas diferentes", () => {
  const stored = toColumn(510, 510, 900); // borda esquerda em 1920px
  assert.equal(fromColumn(stored, 190, 900), 190); // borda esquerda em 1280px
  assert.equal(fromColumn(toColumn(960, 510, 900), 190, 900), 640);
});
