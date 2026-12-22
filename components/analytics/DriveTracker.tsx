"use client";

import { useEffect } from "react";
import { isExcluded, onLeave, track } from "@/lib/analytics/client";
import { driveEvents, type Snapshot } from "@/lib/analytics/drive";
import { carState } from "@/lib/carState";
import { useGameStore } from "@/store/useGameStore";

const SAMPLE = 2000;
const MAX_POSITIONS = 300;

/** Observa o jogo de fora do canvas: zonas, atalhos, segredos e o percurso. */
export function DriveTracker() {
  useEffect(() => {
    if (isExcluded()) return;
    const snap = (zoneSince: number, continued = false): Snapshot => {
      const s = useGameStore.getState();
      return {
        started: s.started,
        activeZone: s.activeZone,
        zoneSince,
        continued,
        teleportNonce: s.teleport?.nonce ?? 0,
        teleportId: s.teleport?.id ?? null,
        foundSecrets: s.foundSecrets,
      };
    };
    const send = (events: ReturnType<typeof driveEvents>) =>
      events.forEach(({ type, ...data }) => track(type, { ...data, path: "/drive" }));

    let prev = snap(Date.now());
    const unsubscribe = useGameStore.subscribe((state) => {
      const now = Date.now();
      const same = state.activeZone === prev.activeZone;
      const next = snap(same ? prev.zoneSince : now, same && prev.continued);
      send(driveEvents(prev, next, now));
      prev = next;
    });

    // ao esconder a aba, envia o trecho até aqui; o tempo escondido não conta
    const closeZone = () => {
      const now = Date.now();
      const events = driveEvents(prev, { ...prev, activeZone: null }, now);
      send(events);
      prev = { ...prev, zoneSince: now, continued: prev.continued || events.length > 0 };
    };
    const stop = onLeave(closeZone);
    const resume = () => {
      if (document.visibilityState === "visible") prev = { ...prev, zoneSince: Date.now() };
    };
    document.addEventListener("visibilitychange", resume);

    let samples = 0;
    let lastX = carState.x;
    let lastZ = carState.z;
    const timer = window.setInterval(() => {
      const { x, z } = carState;
      if (document.visibilityState !== "visible" || samples >= MAX_POSITIONS) return;
      if (!useGameStore.getState().started || Math.hypot(x - lastX, z - lastZ) < 1) return;
      lastX = x;
      lastZ = z;
      samples++;
      track("position", { props: { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 } });
    }, SAMPLE);

    return () => {
      closeZone();
      unsubscribe();
      stop();
      document.removeEventListener("visibilitychange", resume);
      window.clearInterval(timer);
    };
  }, []);

  return null;
}
