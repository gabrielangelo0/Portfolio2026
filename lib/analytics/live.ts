/** Tempo real do painel: bilhete de acesso ao WebSocket e vigia de eventos novos. */
import { createHmac, timingSafeEqual } from "node:crypto";
import { ensureSchema, type Sql } from "./db";

const TTL = 3_600_000;
const sign = (secret: string, expires: string) => createHmac("sha256", secret).update(`live:${expires}`).digest("hex");

/** O painel (já autenticado) entrega este bilhete ao navegador; o socket não recebe a senha. */
export function liveToken(secret: string, now = Date.now()) {
  const expires = String(now + TTL);
  return `${expires}.${sign(secret, expires)}`;
}

export function validToken(secret: string, token: string, now = Date.now()) {
  const [expires, signature = ""] = token.split(".");
  if (!(Number(expires) > now)) return false;
  const expected = Buffer.from(sign(secret, expires));
  const given = Buffer.from(signature);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Chama `onChange` quando aparece evento novo. Devolve a função que para o vigia. */
export function watchEvents(sql: Sql, onChange: () => void, interval = 3000) {
  let last: string | null = null;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout>;
  const tick = async () => {
    try {
      await ensureSchema(sql);
      const [row] = await sql<{ id: string }[]>`select coalesce(max(id), 0)::text as id from events`;
      if (!stopped && last !== null && row.id !== last) onChange();
      last = row.id;
    } catch (error) {
      console.error("[analytics] falha no tempo real:", error);
    }
    if (!stopped) timer = setTimeout(tick, interval);
  };
  void tick();
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
