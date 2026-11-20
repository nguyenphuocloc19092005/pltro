'use client';

import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatMonthLong, formatMonthShort, formatVnd, formatVndShort } from '@/lib/format';
import type { MonthlyRevenue } from '@/lib/types';
import { CHART_COLORS } from './chart-colors';

interface RevenueChartProps {
  data: MonthlyRevenue[];
}

const SERIES = [
  { key: 'rent', label: 'Tiền phòng', color: CHART_COLORS.rent },
  { key: 'electricity', label: 'Điện', color: CHART_COLORS.electricity },
  { key: 'water', label: 'Nước', color: CHART_COLORS.water },
  { key: 'services', label: 'Dịch vụ', color: CHART_COLORS.services },
] as const;

export function RevenueChart({ data }: RevenueChartProps) {
  const total = data.reduce((sum, month) => sum + month.rent + month.electricity + month.water + month.services, 0);
  const collected = data.reduce((sum, month) => sum + month.collected, 0);
  const chartData = data.map((month) => ({ ...month, label: formatMonthShort(month.period) }));
  const first = data[0];
  const last = data[data.length - 1];

  return (
    <section className="rounded-[var(--radius-card)] border border-line bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-semibold">Doanh thu 6 tháng gần nhất</h2>
          {first !== undefined && last !== undefined && (
            <p className="mt-1 text-sm text-ink-soft">
              Từ {formatMonthLong(first.period)} đến {formatMonthLong(last.period)}, tổng{' '}
              <span className="tabular font-medium text-ink">{formatVnd(total)}</span>
              {total > 0 && (
                <>
                  , đã thu <span className="tabular font-medium text-ink">{formatVnd(collected)}</span>
                </>
              )}
            </p>
          )}
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-soft">
          {SERIES.map((series) => (
            <li key={series.key} className="flex items-center gap-2">
              <span className="size-2.5 rounded-sm" style={{ backgroundColor: series.color }} aria-hidden />
              {series.label}
            </li>
          ))}
          <li className="flex items-center gap-2">
            <span className="h-0.5 w-3 rounded-full" style={{ backgroundColor: CHART_COLORS.collected }} aria-hidden />
            Đã thu
          </li>
        </ul>
      </div>

      <div className="mt-6 h-72" role="img" aria-label="Biểu đồ cột doanh thu tiền phòng, điện, nước, dịch vụ theo tháng và đường số tiền đã thu">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chartData} margin={{ top: 4, right: 4, bottom: 0, left: 0 }} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: CHART_COLORS.axis, fontSize: 12 }} />
            <YAxis
              width={56}
              tickLine={false}
              axisLine={false}
              tick={{ fill: CHART_COLORS.axis, fontSize: 12 }}
              tickFormatter={(value: number) => formatVndShort(value)}
            />
            <Tooltip
              cursor={{ fill: CHART_COLORS.cursor }}
              formatter={(value) => formatVnd(Number(value))}
              contentStyle={{ borderRadius: 12, borderColor: CHART_COLORS.grid, fontSize: 13 }}
            />
            {SERIES.map((series, index) => (
              <Bar
                key={series.key}
                dataKey={series.key}
                name={series.label}
                stackId="revenue"
                fill={series.color}
                radius={index === SERIES.length - 1 ? [6, 6, 0, 0] : [0, 0, 0, 0]}
              />
            ))}
            <Line
              type="monotone"
              dataKey="collected"
              name="Đã thu"
              stroke={CHART_COLORS.collected}
              strokeWidth={2}
              dot={{ r: 3, fill: CHART_COLORS.collected }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
