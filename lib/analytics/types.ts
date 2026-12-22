/** Contrato entre o navegador e o `/api/collect`. Sem dependência de Node. */
export const EVENT_TYPES = [
  "pageview", "click", "scroll", "section", "engagement", "error", "vital",
  "shot", "game_start", "zone", "teleport", "secret", "position",
] as const;

export type EventType = (typeof EVENT_TYPES)[number];
export type Props = Record<string, string | number | boolean>;
export type AnalyticsEvent = { type: EventType; path: string; name?: string; props?: Props; at: number };
export type VisitContext = {
  referrer: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  screenW: number;
  screenH: number;
  lang: string;
};
export type Batch = { visitId: string; context: VisitContext; events: AnalyticsEvent[] };
