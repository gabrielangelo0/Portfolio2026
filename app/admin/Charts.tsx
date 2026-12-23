"use client";

/** Gráficos do painel (Recharts). Recebem os textos já formatados pelo servidor. */
import { Area, AreaChart, Bar, BarChart, CartesianGrid, LabelList, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

// coral do portfólio, um tom abaixo de --accent para passar no contraste de gráfico
const CORAL = "#e8603f";
const BLUE = "#3987e5";
const tick = { fill: "rgba(245,245,247,0.55)", fontSize: 12 };
const grid = "rgba(255,255,255,0.08)";
const tooltip = {
  contentStyle: { background: "rgba(18,18,24,0.92)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 14, fontSize: 12 },
  labelStyle: { color: "#f5f5f7" },
  itemStyle: { color: "#f5f5f7" },
};
/** O Recharts quebra linha nos espaços; espaço inseparável mantém o rótulo inteiro. */
const oneLine = (text: string) => text.replace(/ /g, "\u00a0");
const short = (text: string) => oneLine(text.length > 19 ? `${text.slice(0, 18).trimEnd()}…` : text);

export function RankChart({ rows }: { rows: { label: string; count: number; text: string }[] }) {
  return (
    <ResponsiveContainer width="100%" height={rows.length * 30 + 8}>
      <BarChart data={rows.map((r) => ({ ...r, text: oneLine(r.text) }))} layout="vertical" margin={{ top: 0, right: 72, bottom: 0, left: 0 }}>
        <XAxis type="number" hide domain={[0, "dataMax"]} />
        <YAxis type="category" dataKey="label" width={150} tick={tick} tickFormatter={short} axisLine={false} tickLine={false} interval={0} />
        <Tooltip {...tooltip} cursor={{ fill: "rgba(255,255,255,0.05)" }} formatter={(_value, _name, item) => [item.payload.text, ""]} separator="" />
        <Bar dataKey="count" fill={CORAL} radius={[0, 4, 4, 0]} barSize={14} minPointSize={3} isAnimationActive={false}>
          <LabelList dataKey="text" position="right" fill="#f5f5f7" fontSize={12} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function TrendChart({ data }: { data: { day: string; visits: number; visitors: number }[] }) {
  // um dia só não desenha linha: vira duas colunas
  const single = data.length === 1;
  const Chart = single ? BarChart : AreaChart;
  const series = [
    ["visits", "Visitas", CORAL, undefined],
    ["visitors", "Visitantes", BLUE, "5 4"],
  ] as const;
  return (
    <ResponsiveContainer width="100%" height={240}>
      <Chart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid stroke={grid} vertical={false} />
        <XAxis dataKey="day" tick={tick} axisLine={{ stroke: grid }} tickLine={false} minTickGap={24} />
        <YAxis tick={tick} width={36} axisLine={false} tickLine={false} allowDecimals={false} />
        <Tooltip {...tooltip} cursor={single ? { fill: "rgba(255,255,255,0.05)" } : { stroke: grid }} />
        <Legend wrapperStyle={{ fontSize: 12 }} itemSorter={null} />
        {series.map(([key, name, color, dash]) =>
          single ? (
            <Bar key={key} dataKey={key} name={name} fill={color} radius={[4, 4, 0, 0]} maxBarSize={56} isAnimationActive={false} />
          ) : (
            <Area key={key} dataKey={key} name={name} stroke={color} strokeDasharray={dash} strokeWidth={2} fill={color} fillOpacity={0.1} dot={data.length <= 7} isAnimationActive={false} />
          ),
        )}
      </Chart>
    </ResponsiveContainer>
  );
}
