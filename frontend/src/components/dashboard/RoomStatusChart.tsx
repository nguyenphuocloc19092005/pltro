'use client';

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { formatPercent } from '@/lib/format';
import type { RoomStatusCount } from '@/lib/types';
import { ROOM_STATUS_META } from './chart-colors';

interface RoomStatusChartProps {
  data: RoomStatusCount[];
  scopeLabel?: string;
}

export function RoomStatusChart({ data, scopeLabel = 'Tất cả dãy trọ' }: RoomStatusChartProps) {
  const total = data.reduce((sum, item) => sum + item.count, 0);
  const chartData = data.map((item) => ({
    ...item,
    name: ROOM_STATUS_META[item.status].label,
    color: ROOM_STATUS_META[item.status].color,
  }));

  return (
    <section className="flex flex-col rounded-[var(--radius-card)] border border-line bg-white p-5">
      <h2 className="font-semibold">Trạng thái phòng</h2>
      <p className="mt-1 text-sm text-ink-soft">{scopeLabel}, tính đến hôm nay</p>

      <div className="relative mx-auto mt-4 h-52 w-full max-w-[240px]" role="img" aria-label="Biểu đồ tròn tỷ lệ trạng thái phòng">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={chartData}
              dataKey="count"
              nameKey="name"
              innerRadius="68%"
              outerRadius="100%"
              paddingAngle={2}
              stroke="none"
              startAngle={90}
              endAngle={-270}
            >
              {chartData.map((item) => (
                <Cell key={item.status} fill={item.color} />
              ))}
            </Pie>
            <Tooltip
              formatter={(value) => `${String(value)} phòng`}
              contentStyle={{ borderRadius: 12, borderColor: '#e3e6eb', fontSize: 13 }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="tabular text-3xl font-semibold tracking-tight">{total}</span>
          <span className="text-sm text-ink-soft">phòng</span>
        </div>
      </div>

      <ul className="mt-6 space-y-2.5">
        {chartData.map((item) => (
          <li key={item.status} className="flex items-center gap-3 text-sm">
            <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} aria-hidden />
            <span className="flex-1">{item.name}</span>
            <span className="tabular font-medium">{item.count}</span>
            <span className="tabular w-14 text-right text-ink-soft">
              {formatPercent(total > 0 ? (item.count / total) * 100 : 0)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
