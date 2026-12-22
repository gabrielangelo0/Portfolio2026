import { toCsv } from "@/lib/analytics/csv";
import { getSql } from "@/lib/analytics/db";
import { exportRows, parseFilters } from "@/lib/analytics/queries";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const sql = getSql();
  if (!sql) return new Response("Banco não configurado.", { status: 503 });
  const filters = parseFilters(Object.fromEntries(new URL(request.url).searchParams));
  const csv = toCsv(await exportRows(sql, filters));
  return new Response("\uFEFF" + csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="metricas-${filters.days}d.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
