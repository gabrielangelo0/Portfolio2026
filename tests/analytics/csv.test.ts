import { test } from "node:test";
import assert from "node:assert/strict";
import { toCsv } from "../../lib/analytics/csv";

test("escapa e neutraliza fórmulas", () => {
  assert.equal(toCsv([]), "");
  const csv = toCsv([{ a: 'x,"y"', b: "=HYPERLINK(1)", c: -5, d: { k: 1 }, e: null, f: new Date(0) }]);
  assert.equal(csv, 'a,b,c,d,e,f\r\n"x,""y""",\'=HYPERLINK(1),-5,"{""k"":1}",,1970-01-01T00:00:00.000Z\r\n');
  for (const start of ["+1", "-1", "@x", "\tx"]) assert.match(toCsv([{ a: start }]).split("\r\n")[1], /^'|^"'/);
});
