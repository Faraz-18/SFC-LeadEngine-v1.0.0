'use client';

import { useEffect, useState, useRef } from 'react';
import { TrendingUp, Calendar, Activity, Database } from 'lucide-react';
import { formatNumber, formatDateTime } from '@/lib/utils';
import { cn } from '@/lib/utils';
import { ChartCard, CountryBarChart, DesignationDonutChart, IndustryBarChart } from './Charts';
import type { StatsResponse, ScrapeJob } from '@/types';

// ─── ANIMATED COUNTER ────────────────────────────────────────
function AnimatedNumber({ value }: { value: number }) {
  const [display, setDisplay] = useState(0);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    const duration = 800;
    const start = performance.now();
    const from = display;

    const animate = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(from + (value - from) * eased));
      if (progress < 1) rafRef.current = requestAnimationFrame(animate);
    };

    rafRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(rafRef.current);
  }, [value]);

  return <span className="tabular-nums">{formatNumber(display)}</span>;
}

// ─── STAT CARD ────────────────────────────────────────────────
interface StatCardProps {
  label: string;
  value: number;
  icon: React.ReactNode;
  accent?: boolean;
}

function StatCard({ label, value, icon, accent }: StatCardProps) {
  return (
    <div className={cn(
      'rounded-xl border p-5 shadow-card',
      accent
        ? 'border-accent/30 bg-accent/5'
        : 'border-border bg-surface'
    )}>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-text-muted">{label}</p>
          <p className={cn('mt-2 text-3xl font-bold', accent ? 'text-accent' : 'text-text-primary')}>
            <AnimatedNumber value={value} />
          </p>
        </div>
        <div className={cn(
          'rounded-lg p-2.5',
          accent ? 'bg-accent/20 text-accent' : 'bg-surface-2 text-text-muted'
        )}>
          {icon}
        </div>
      </div>
    </div>
  );
}

// ─── STATUS BADGE ─────────────────────────────────────────────
function StatusBadge({ status }: { status: ScrapeJob['status'] }) {
  const styles: Record<ScrapeJob['status'], string> = {
    pending: 'bg-warning/10 text-warning',
    running: 'bg-accent/10 text-accent animate-pulse',
    completed: 'bg-success/10 text-success',
    failed: 'bg-danger/10 text-danger',
  };
  return (
    <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', styles[status])}>
      {status}
    </span>
  );
}

// ─── MAIN COMPONENT ──────────────────────────────────────────
export default function StatsPanel() {
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchStats = async () => {
    try {
      const res = await fetch('/api/stats');
      if (!res.ok) return;
      setStats(await res.json());
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
    const iv = setInterval(fetchStats, 30000);
    return () => clearInterval(iv);
  }, []);

  return (
    <div className="space-y-6">
      {/* Summary cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <StatCard
          label="Total Leads"
          value={stats?.total ?? 0}
          icon={<Database className="h-5 w-5" />}
          accent
        />
        <StatCard
          label="Added Today"
          value={stats?.today ?? 0}
          icon={<TrendingUp className="h-5 w-5" />}
        />
        <StatCard
          label="This Week"
          value={stats?.week ?? 0}
          icon={<Calendar className="h-5 w-5" />}
        />
        <StatCard
          label="Active Jobs"
          value={stats?.active_jobs ?? 0}
          icon={<Activity className="h-5 w-5" />}
        />
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <ChartCard title="Top 10 Countries">
          {loading
            ? <div className="h-60 animate-pulse rounded-lg bg-surface-2" />
            : <CountryBarChart data={stats?.by_country ?? []} />}
        </ChartCard>

        <ChartCard title="Designations">
          {loading
            ? <div className="h-60 animate-pulse rounded-lg bg-surface-2" />
            : <DesignationDonutChart data={stats?.by_designation ?? []} />}
        </ChartCard>

        <ChartCard title="Top Industries">
          {loading
            ? <div className="h-60 animate-pulse rounded-lg bg-surface-2" />
            : <IndustryBarChart data={stats?.by_industry ?? []} />}
        </ChartCard>
      </div>

      {/* Live activity log */}
      <div className="rounded-xl border border-border bg-surface shadow-card">
        <div className="flex items-center justify-between border-b border-border px-5 py-3">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-text-muted">
            Scraping Activity
          </h3>
          <div className="flex items-center gap-1.5">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
            </span>
            <span className="text-xs text-success">Live</span>
          </div>
        </div>

        {loading ? (
          <div className="p-4 space-y-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-8 animate-pulse rounded bg-surface-2" />
            ))}
          </div>
        ) : !stats?.recent_jobs?.length ? (
          <div className="px-5 py-8 text-center text-sm text-text-muted">
            No scrape jobs yet. Jobs will appear here once the scraper is running.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-2">
                  {['Country', 'City', 'Industry', 'Source', 'Status', 'Found', 'Inserted', 'Started'].map((h) => (
                    <th key={h} className="px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wider text-text-muted">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {stats.recent_jobs.map((job) => (
                  <tr key={job.id} className="hover:bg-surface-2 transition-colors">
                    <td className="px-4 py-2.5 text-text-primary">{job.country ?? '—'}</td>
                    <td className="px-4 py-2.5 text-text-secondary">{job.city ?? '—'}</td>
                    <td className="px-4 py-2.5 text-text-secondary">{job.industry ?? '—'}</td>
                    <td className="px-4 py-2.5">
                      <span className="rounded bg-surface-3 px-2 py-0.5 text-xs text-text-muted">
                        {job.source?.replace(/_/g, ' ') ?? '—'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5"><StatusBadge status={job.status} /></td>
                    <td className="px-4 py-2.5 tabular-nums text-text-secondary">{formatNumber(job.records_found)}</td>
                    <td className="px-4 py-2.5 tabular-nums text-success">{formatNumber(job.records_inserted)}</td>
                    <td className="px-4 py-2.5 text-xs text-text-muted">
                      {job.started_at ? formatDateTime(job.started_at) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
