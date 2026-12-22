/** O que mudou no jogo, traduzido em eventos. Puro, para testar sem WebGL. */
import type { EventType, Props } from "./types";

export type Snapshot = {
  started: boolean;
  activeZone: string | null;
  zoneSince: number;
  /** A estadia atual já teve um trecho enviado (a aba foi escondida). */
  continued?: boolean;
  teleportNonce: number;
  teleportId: string | null;
  foundSecrets: readonly string[];
};

export function driveEvents(prev: Snapshot, next: Snapshot, now: number) {
  const events: { type: EventType; name?: string; props?: Props }[] = [];
  if (!prev.started && next.started) events.push({ type: "game_start" });
  // menos de meio segundo é o carro cruzando a borda, não uma visita
  if (prev.activeZone && prev.activeZone !== next.activeZone && now - prev.zoneSince >= 500)
    events.push({ type: "zone", name: prev.activeZone, props: { ms: now - prev.zoneSince, ...(prev.continued && { cont: true }) } });
  if (next.teleportNonce !== prev.teleportNonce && next.teleportId)
    events.push({ type: "teleport", name: next.teleportId });
  for (const id of next.foundSecrets)
    if (!prev.foundSecrets.includes(id)) events.push({ type: "secret", name: id });
  return events;
}
