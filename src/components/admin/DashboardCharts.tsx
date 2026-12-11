import { formatRub } from "@/lib/admin/projects-ui";

export interface MonthPoint {
  label: string;
  leads: number;
  orders: number;
  revenue: number;
  margin: number;
}

const WIDTH = 640;
const HEIGHT = 220;
const PAD = 28;
const PLOT_W = WIDTH - PAD * 2;
const PLOT_H = HEIGHT - PAD * 2;

function barPath(x: number, y: number, width: number, height: number): string {
  const r = Math.min(6, width / 2, height / 2);
  if (height <= 0) return "";
  return `M ${x} ${y + height} L ${x} ${y + r} Q ${x} ${y} ${x + r} ${y} L ${
    x + width - r
  } ${y} Q ${x + width} ${y} ${x + width} ${y + r} L ${x + width} ${
    y + height
  } Z`;
}

/** Заявки и заказы по месяцам — сгруппированные столбцы. */
export function ActivityChart({ data }: { data: readonly MonthPoint[] }) {
  const max = Math.max(1, ...data.map((point) => Math.max(point.leads, point.orders)));
  const slot = PLOT_W / Math.max(1, data.length);
  const barW = Math.min(22, slot / 3);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 text-[0.68rem] text-ink/55">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#b8794a]" /> заявки
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#4f6b57]" /> заказы
        </span>
      </div>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="mt-2 h-auto w-full"
        role="img"
        aria-label="Заявки и заказы по месяцам"
      >
        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
          const y = PAD + PLOT_H * (1 - ratio);
          return (
            <g key={ratio}>
              <line
                x1={PAD}
                x2={WIDTH - PAD}
                y1={y}
                y2={y}
                stroke="currentColor"
                strokeOpacity={0.08}
              />
              <text
                x={PAD - 6}
                y={y + 4}
                textAnchor="end"
                fontSize="10"
                fill="currentColor"
                fillOpacity={0.4}
              >
                {Math.round(max * ratio)}
              </text>
            </g>
          );
        })}
        {data.map((point, index) => {
          const center = PAD + slot * index + slot / 2;
          const leadsH = (point.leads / max) * PLOT_H;
          const ordersH = (point.orders / max) * PLOT_H;
          return (
            <g key={point.label}>
              <path
                d={barPath(
                  center - barW - 1,
                  PAD + PLOT_H - leadsH,
                  barW,
                  leadsH,
                )}
                fill="#b8794a"
                opacity={0.85}
              />
              <path
                d={barPath(center + 1, PAD + PLOT_H - ordersH, barW, ordersH)}
                fill="#4f6b57"
                opacity={0.85}
              />
              <text
                x={center}
                y={HEIGHT - 6}
                textAnchor="middle"
                fontSize="10"
                fill="currentColor"
                fillOpacity={0.45}
              >
                {point.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** Выручка и маржа по месяцам — линия и заливка. */
export function RevenueChart({ data }: { data: readonly MonthPoint[] }) {
  const max = Math.max(1, ...data.map((point) => Math.max(point.revenue, point.margin)));
  const slot = PLOT_W / Math.max(1, data.length);
  const x = (index: number) => PAD + slot * index + slot / 2;
  const y = (value: number) => PAD + PLOT_H - (value / max) * PLOT_H;
  const points = (key: "revenue" | "margin") =>
    data.map((point, index) => `${x(index)},${y(point[key])}`).join(" ");

  const revenueArea = data.length
    ? `M ${x(0)} ${PAD + PLOT_H} L ${data
        .map((point, index) => `${x(index)} ${y(point.revenue)}`)
        .join(" L ")} L ${x(data.length - 1)} ${PAD + PLOT_H} Z`
    : "";

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 text-[0.68rem] text-ink/55">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4 bg-[#4f6b57]" /> выручка
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4 bg-[#b8794a]" /> маржа
        </span>
      </div>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="mt-2 h-auto w-full"
        role="img"
        aria-label="Выручка и маржа по месяцам"
      >
        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
          const lineY = PAD + PLOT_H * (1 - ratio);
          return (
            <line
              key={ratio}
              x1={PAD}
              x2={WIDTH - PAD}
              y1={lineY}
              y2={lineY}
              stroke="currentColor"
              strokeOpacity={0.08}
            />
          );
        })}
        {revenueArea ? <path d={revenueArea} fill="#4f6b57" opacity={0.14} /> : null}
        <polyline
          points={points("revenue")}
          fill="none"
          stroke="#4f6b57"
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <polyline
          points={points("margin")}
          fill="none"
          stroke="#b8794a"
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {data.map((point, index) => (
          <text
            key={point.label}
            x={x(index)}
            y={HEIGHT - 6}
            textAnchor="middle"
            fontSize="10"
            fill="currentColor"
            fillOpacity={0.45}
          >
            {point.label}
          </text>
        ))}
      </svg>
      <p className="mt-1 text-right text-[0.66rem] text-ink/40">
        максимум: {formatRub(max)}
      </p>
    </div>
  );
}

/** Воронка/распределение статусов — горизонтальные полосы. */
export function StatusBars({
  items,
}: {
  items: ReadonlyArray<{ label: string; value: number; tone?: string }>;
}) {
  const max = Math.max(1, ...items.map((item) => item.value));
  return (
    <ul className="space-y-2.5">
      {items.map((item) => (
        <li key={item.label}>
          <div className="flex items-baseline justify-between gap-3 text-[0.72rem]">
            <span className="text-ink/60">{item.label}</span>
            <span className="font-semibold tabular-nums">{item.value}</span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-ink/6">
            <div
              className={`h-full rounded-full ${item.tone ?? "bg-ink/35"}`}
              style={{ width: `${Math.round((item.value / max) * 100)}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
