'use client';

import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from 'recharts';
import { cn, formatNumber } from '@/lib/utils';

// ─── PALETTE ─────────────────────────────────────────────────
const BLUE_SHADES = [
  '#3b82f6', '#60a5fa', '#2563eb', '#93c5fd', '#1d4ed8',
  '#bfdbfe', '#1e40af', '#dbeafe', '#1e3a8a', '#eff6ff',
];

interface CountryBarChartProps {
  data: { country: string; count: number }[];
}

export function CountryBarChart({ data }: CountryBarChartProps) {
  if (!data.length) return <ChartEmpty />;
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16, top: 4, bottom: 4 }}>
        <XAxis
          type="number"
          tick={{ fill: '#64748b', fontSize: 11 }}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v: number) => formatNumber(v)}
        />
        <YAxis
          type="category"
          dataKey="country"
          tick={{ fill: '#94a3b8', fontSize: 11 }}
          axisLine={false}
          tickLine={false}
          width={90}
        />
        <Tooltip
          contentStyle={{ background: '#1a1a1a', border: '1px solid #2a2a2a', borderRadius: 8 }}
          labelStyle={{ color: '#f1f5f9', fontSize: 12 }}
          itemStyle={{ color: '#94a3b8', fontSize: 12 }}
          formatter={(v: number) => [formatNumber(v), 'Leads']}
        />
        <Bar dataKey="count" radius={[0, 4, 4, 0]} maxBarSize={18}>
          {data.map((_, i) => (
            <Cell key={i} fill={BLUE_SHADES[i % BLUE_SHADES.length]} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

interface DonutChartProps {
  data: { designation: string; count: number }[];
}

export function DesignationDonutChart({ data }: DonutChartProps) {
  if (!data.length) return <ChartEmpty />;
  const total = data.reduce((s, d) => s + d.count, 0);

  return (
    <ResponsiveContainer width="100%" height={240}>
      <PieChart>
        <Pie
          data={data}
          dataKey="count"
          nameKey="designation"
          cx="50%"
          cy="50%"
          innerRadius={55}
          outerRadius={85}
          paddingAngle={2}
        >
          {data.map((_, i) => (
            <Cell key={i} fill={BLUE_SHADES[i % BLUE_SHADES.length]} />
          ))}
        </Pie>
        <Tooltip
          contentStyle={{ background: '#1a1a1a', border: '1px solid #2a2a2a', borderRadius: 8 }}
          labelStyle={{ color: '#f1f5f9', fontSize: 12 }}
          itemStyle={{ color: '#94a3b8', fontSize: 12 }}
          formatter={(v: number, name: string) => [
            `${formatNumber(v)} (${((v / total) * 100).toFixed(1)}%)`,
            name,
          ]}
        />
        <Legend
          formatter={(value: string) => (
            <span style={{ color: '#94a3b8', fontSize: 11 }}>{value}</span>
          )}
        />
        {/* Center label */}
        <text x="50%" y="50%" textAnchor="middle" dominantBaseline="middle">
          <tspan x="50%" dy="-6" fontSize={20} fontWeight={700} fill="#f1f5f9">
            {formatNumber(total)}
          </tspan>
          <tspan x="50%" dy={18} fontSize={11} fill="#64748b">total</tspan>
        </text>
      </PieChart>
    </ResponsiveContainer>
  );
}

interface IndustryBarChartProps {
  data: { industry: string; count: number }[];
}

export function IndustryBarChart({ data }: IndustryBarChartProps) {
  if (!data.length) return <ChartEmpty />;
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} margin={{ left: 4, right: 16, top: 4, bottom: 40 }}>
        <XAxis
          dataKey="industry"
          tick={{ fill: '#94a3b8', fontSize: 10 }}
          axisLine={false}
          tickLine={false}
          angle={-35}
          textAnchor="end"
        />
        <YAxis
          tick={{ fill: '#64748b', fontSize: 11 }}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v: number) => formatNumber(v)}
        />
        <Tooltip
          contentStyle={{ background: '#1a1a1a', border: '1px solid #2a2a2a', borderRadius: 8 }}
          labelStyle={{ color: '#f1f5f9', fontSize: 12 }}
          itemStyle={{ color: '#94a3b8', fontSize: 12 }}
          formatter={(v: number) => [formatNumber(v), 'Leads']}
        />
        <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={32}>
          {data.map((_, i) => (
            <Cell key={i} fill={BLUE_SHADES[i % BLUE_SHADES.length]} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

function ChartEmpty() {
  return (
    <div className="flex h-[240px] items-center justify-center text-sm text-text-muted">
      No data yet
    </div>
  );
}

interface ChartCardProps {
  title: string;
  children: React.ReactNode;
  className?: string;
}

export function ChartCard({ title, children, className }: ChartCardProps) {
  return (
    <div className={cn('rounded-xl border border-border bg-surface p-5 shadow-card', className)}>
      <h3 className="mb-4 text-sm font-semibold uppercase tracking-wider text-text-muted">{title}</h3>
      {children}
    </div>
  );
}
