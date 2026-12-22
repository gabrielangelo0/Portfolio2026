/** Funções puras do lado do servidor: validação, user-agent, origem e hash. */
import { createHash } from "node:crypto";
import { EVENT_TYPES, type AnalyticsEvent, type Batch, type EventType, type Props } from "./types";

export * from "./types";

const MAX_EVENTS = 50;
const MAX_TEXT = 300;
const DAY = 86_400_000;

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
// o Postgres recusa o byte zero em texto e em jsonb
const text = (v: unknown) => (typeof v === "string" ? v.replace(/\u0000/g, "").slice(0, MAX_TEXT) : "");
const int = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(100_000, Math.round(v))) : 0;

// o painel faz contas com estes: texto ou número absurdo quebraria as consultas
const NUMERIC: Record<string, [number, number]> = {
  ms: [0, 21_600_000],
  depth: [0, 100],
  value: [0, 600_000],
  x: [-1000, 1000],
  y: [-1000, 1000],
  z: [-1000, 1000],
};

function parseProps(input: unknown): Props | undefined {
  if (!isObject(input)) return undefined;
  const props: Props = {};
  for (const [key, value] of Object.entries(input).slice(0, 12)) {
    const range = Object.hasOwn(NUMERIC, key) ? NUMERIC[key] : undefined;
    if (range) {
      if (typeof value === "number" && Number.isFinite(value))
        props[key] = Math.max(range[0], Math.min(range[1], value));
    } else if (typeof value === "string") props[text(key)] = text(value);
    else if (typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value)))
      props[text(key)] = value;
  }
  return props;
}

function parseEvent(input: unknown, now: number): AnalyticsEvent | null {
  if (!isObject(input)) return null;
  if (!EVENT_TYPES.includes(input.type as EventType)) return null;
  const path = text(input.path);
  if (!path.startsWith("/") || path.startsWith("/admin")) return null;
  const at = typeof input.at === "number" && Math.abs(now - input.at) < DAY ? input.at : now;
  return {
    type: input.type as EventType,
    path,
    name: text(input.name) || undefined,
    props: parseProps(input.props),
    at,
  };
}

export function parseBatch(input: unknown): Batch | null {
  if (!isObject(input) || !isObject(input.context) || !Array.isArray(input.events)) return null;
  if (typeof input.visitId !== "string" || !/^[A-Za-z0-9-]{8,64}$/.test(input.visitId)) return null;
  if (input.events.length === 0 || input.events.length > MAX_EVENTS) return null;
  const now = Date.now();
  const events = input.events.map((e) => parseEvent(e, now));
  if (events.some((e) => e === null)) return null;
  const c = input.context;
  return {
    visitId: input.visitId,
    context: {
      referrer: text(c.referrer),
      utmSource: text(c.utmSource),
      utmMedium: text(c.utmMedium),
      utmCampaign: text(c.utmCampaign),
      screenW: int(c.screenW),
      screenH: int(c.screenH),
      lang: text(c.lang),
    },
    events: events as AnalyticsEvent[],
  };
}

export function parseUserAgent(ua: string) {
  const bot =
    !ua || /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|whatsapp\/|curl|wget|python|node-fetch/i.test(ua);
  const device: "mobile" | "tablet" | "desktop" = /iPad|Tablet|Android(?!.*Mobile)/i.test(ua)
    ? "tablet"
    : /Mobi|iPhone|iPod/i.test(ua)
      ? "mobile"
      : "desktop";
  const browser = /Edg(e|A|iOS)?\//.test(ua) ? "Edge"
    : /OPR\/|Opera/.test(ua) ? "Opera"
    : /SamsungBrowser/.test(ua) ? "Samsung Internet"
    : /Firefox|FxiOS/.test(ua) ? "Firefox"
    : /LinkedInApp/.test(ua) ? "LinkedIn"
    : /Instagram/.test(ua) ? "Instagram"
    : /Chrome|CriOS/.test(ua) ? "Chrome"
    : /Safari/.test(ua) ? "Safari"
    : "Outro";
  const os = /iPhone|iPad|iPod/.test(ua) ? "iOS"
    : /Android/.test(ua) ? "Android"
    : /Mac OS X/.test(ua) ? "macOS"
    : /Windows/.test(ua) ? "Windows"
    : /CrOS/.test(ua) ? "ChromeOS"
    : /Linux/.test(ua) ? "Linux"
    : "Outro";
  return { device, browser, os, bot };
}

export function referrerHost(referrer: string, ownHost: string): string {
  try {
    const host = new URL(referrer).hostname.replace(/^www\./, "");
    return host === ownHost.split(":")[0].replace(/^www\./, "") ? "" : host;
  } catch {
    return "";
  }
}

export function visitorHash(secret: string, date: Date, ip: string, ua: string): string {
  return createHash("sha256")
    .update(`${secret}|${date.toISOString().slice(0, 10)}|${ip}|${ua}`)
    .digest("hex");
}
