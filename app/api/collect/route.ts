import { parseBatch, parseUserAgent, referrerHost, visitorHash } from "@/lib/analytics/core";
import { getSql, saveBatch } from "@/lib/analytics/db";

export const runtime = "nodejs";

const MAX_BYTES = 64 * 1024;
const reply = (status: number) => new Response(null, { status });

function decode(value: string | null) {
  try {
    return decodeURIComponent(value ?? "").slice(0, 100);
  } catch {
    return "";
  }
}

function sameOrigin(origin: string | null, host: string | null) {
  try {
    return !!origin && new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function POST(request: Request): Promise<Response> {
  const headers = request.headers;
  const host = headers.get("host");
  if (!sameOrigin(headers.get("origin"), host)) return reply(403);
  if (Number(headers.get("content-length")) > MAX_BYTES) return reply(413);

  const raw = await request.text();
  if (raw.length > MAX_BYTES) return reply(413);
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return reply(400);
  }
  const batch = parseBatch(json);
  if (!batch) return reply(400);

  const ua = headers.get("user-agent") ?? "";
  const { bot, ...agent } = parseUserAgent(ua);
  const sql = getSql();
  const secret = process.env.ANALYTICS_SECRET;
  if (bot || !sql || !secret) return reply(204);

  // o IP só existe aqui, dentro do hash do dia
  const ip = headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "";
  try {
    await saveBatch(sql, batch, {
      ...agent,
      visitor: visitorHash(secret, new Date(), ip, ua),
      referrer: referrerHost(batch.context.referrer, host!),
      country: decode(headers.get("x-vercel-ip-country")),
      region: decode(headers.get("x-vercel-ip-country-region")),
      city: decode(headers.get("x-vercel-ip-city")),
    });
  } catch (error) {
    console.error("[analytics] falha ao gravar:", error);
  }
  return reply(204);
}
