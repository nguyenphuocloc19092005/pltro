import type { ReactNode } from 'react';

interface KpiCardProps {
  label: string;
  value: string;
  /** Secondary line under the value: trend, breakdown, warning... */
  detail?: ReactNode;
  tone?: 'default' | 'alert';
  children?: ReactNode;
}

export function KpiCard({ label, value, detail, tone = 'default', children }: KpiCardProps) {
  return (
    <section
      className={`flex flex-col rounded-[var(--radius-card)] border p-5 ${
        tone === 'alert' ? 'border-danger/30 bg-danger-soft/40' : 'border-line bg-white'
      }`}
    >
      <h2 className="text-sm text-ink-soft">{label}</h2>
      <p className="tabular mt-2 text-[28px] font-semibold leading-tight tracking-tight">{value}</p>
      {detail !== undefined && <div className="mt-1 text-sm text-ink-soft">{detail}</div>}
      {children !== undefined && <div className="mt-auto pt-4">{children}</div>}
    </section>
  );
}

interface TrendProps {
  /** Percentage change, e.g. 6.2 or -3.1 */
  value: number;
  suffix: string;
}

export function Trend({ value, suffix }: TrendProps) {
  const isUp = value >= 0;
  return (
    <span>
      <span className={`font-medium ${isUp ? 'text-brand' : 'text-danger'}`}>
        {isUp ? '+' : ''}
        {value.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%
      </span>{' '}
      {suffix}
    </span>
  );
}
