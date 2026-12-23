/** Fila e envio no navegador. Nada daqui pode quebrar a página. */
import type { AnalyticsEvent, EventType, Props, VisitContext } from "./types";

type Visit = { visitId: string; context: VisitContext };

let queue: AnalyticsEvent[] = [];
let visit: Visit | null = null;
let listening = false;
const leaveHooks = new Set<() => void>();

function read(storage: () => Storage, key: string): string | null {
  try {
    return storage().getItem(key);
  } catch {
    return null;
  }
}

const OWNER = "portfolio:owner";
const COUNT_ME = "portfolio:count-me";

/** O dono pediu para as visitas deste navegador entrarem nos números. */
export function countsOwner(): boolean {
  return read(() => localStorage, COUNT_ME) === "1";
}

export function setCountOwner(on: boolean): void {
  try {
    localStorage.setItem(COUNT_ME, on ? "1" : "");
  } catch {
    // sem storage não há marca de dono, então já está contando
  }
}

export function isExcluded(): boolean {
  if (typeof window === "undefined") return true;
  return (
    (!!read(() => localStorage, OWNER) && !countsOwner()) ||
    new URLSearchParams(location.search).has("__heatmap") ||
    location.pathname.startsWith("/admin") ||
    navigator.webdriver === true
  );
}

/** Chegar por um link de campanha diferente conta como outra visita. */
function sameCampaign(value: Visit) {
  const source = new URLSearchParams(location.search).get("utm_source");
  return !source || source === value.context.utmSource;
}

function currentVisit(): Visit {
  const saved = read(() => sessionStorage, "portfolio:visit");
  if (saved) {
    try {
      const parsed = JSON.parse(saved) as Visit;
      if (sameCampaign(parsed)) return (visit = parsed);
      visit = null;
    } catch {
      // valor corrompido: começa outra visita
    }
  }
  if (visit && !saved && sameCampaign(visit)) {
    store(visit);
    return visit;
  }
  const params = new URLSearchParams(location.search);
  visit = {
    visitId: crypto.randomUUID(),
    context: {
      referrer: document.referrer,
      utmSource: params.get("utm_source") ?? "",
      utmMedium: params.get("utm_medium") ?? "",
      utmCampaign: params.get("utm_campaign") ?? "",
      screenW: window.innerWidth,
      screenH: window.innerHeight,
      lang: navigator.language,
    },
  };
  store(visit);
  return visit;
}

function store(value: Visit) {
  try {
    sessionStorage.setItem("portfolio:visit", JSON.stringify(value));
  } catch {
    // sem storage a visita vive só na memória desta página
  }
}

export function flush(): void {
  try {
    if (!queue.length || isExcluded()) {
      queue = [];
      return;
    }
    const { visitId, context } = visit ?? currentVisit();
    while (queue.length) {
      const events = queue.splice(0, 20);
      const body = JSON.stringify({ visitId, context, events });
      navigator.sendBeacon("/api/collect", new Blob([body], { type: "application/json" }));
    }
  } catch {
    queue = [];
  }
}

/** Roda antes do último envio, para quem acumula tempo poder fechar a conta. */
export function onLeave(hook: () => void): () => void {
  listen();
  leaveHooks.add(hook);
  return () => void leaveHooks.delete(hook);
}

function leave() {
  leaveHooks.forEach((hook) => hook());
  flush();
}

function listen() {
  if (listening) return;
  listening = true;
  window.setInterval(flush, 5000);
  window.addEventListener("pagehide", leave);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") leave();
  });
}

export function track(type: EventType, data: { name?: string; props?: Props; path?: string } = {}): void {
  try {
    if (isExcluded()) return;
    listen();
    // a fila é de uma visita só: se a campanha mudou, envia a anterior antes
    if (visit && !sameCampaign(visit)) flush();
    currentVisit();
    queue.push({ type, path: location.pathname, at: Date.now(), ...data });
    if (queue.length >= 20) flush();
  } catch {
    // métrica nunca derruba o site
  }
}
