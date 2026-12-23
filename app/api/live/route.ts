import { upgradeWebSocket } from "@vercel/functions";
import { getSql } from "@/lib/analytics/db";
import { validToken, watchEvents } from "@/lib/analytics/live";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300; // o navegador reconecta quando a função encerra

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const secret = process.env.ANALYTICS_SECRET;
  const sql = getSql();
  if (!secret || !validToken(secret, url.searchParams.get("t") ?? "")) return new Response(null, { status: 401 });
  if (request.headers.get("upgrade")?.toLowerCase() !== "websocket" || !sql) return new Response(null, { status: 426 });

  return upgradeWebSocket((ws) => {
    const stop = watchEvents(sql, () => ws.send("changed"));
    ws.on("close", stop);
    ws.on("error", stop);
  });
}
