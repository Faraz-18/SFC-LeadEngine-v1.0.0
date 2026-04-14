'use client';

import { useEffect, useState } from 'react';
import { Zap, Database, Activity } from 'lucide-react';
import { formatNumber } from '@/lib/utils';

export default function Header() {
  const [total, setTotal] = useState<number | null>(null);
  const [activeJobs, setActiveJobs] = useState(0);
  const [lastUpdated, setLastUpdated] = useState<string>('');

  const fetchStats = async () => {
    try {
      const res = await fetch('/api/stats');
      if (!res.ok) return;
      const data = await res.json();
      setTotal(data.total ?? 0);
      setActiveJobs(data.active_jobs ?? 0);
      setLastUpdated(new Date().toLocaleTimeString());
    } catch {
      // silent
    }
  };

  useEffect(() => {
    fetchStats();
    const interval = setInterval(fetchStats, 30000);
    return () => clearInterval(interval);
  }, []);

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-surface/80 backdrop-blur-md">
      <div className="mx-auto max-w-screen-2xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-4">
          {/* Logo */}
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent shadow-accent">
              <Zap className="h-5 w-5 text-white" fill="white" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-text-primary">
                SFC <span className="text-accent">LeadEngine</span>
              </h1>
              <p className="hidden text-xs text-text-muted sm:block">by SyedFarazCorp</p>
            </div>
          </div>

          {/* Center stats */}
          <div className="flex items-center gap-6">
            {/* Live dot */}
            <div className="flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-75" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-success" />
              </span>
              <span className="text-xs font-semibold uppercase tracking-widest text-success">Live</span>
            </div>

            {/* Total leads counter */}
            <div className="hidden items-center gap-2 sm:flex">
              <Database className="h-4 w-4 text-accent" />
              <div>
                <div className="text-lg font-bold tabular-nums text-text-primary animate-count-up">
                  {total !== null ? formatNumber(total) : '—'}
                </div>
                <div className="text-xs text-text-muted">Total Leads</div>
              </div>
            </div>

            {/* Active jobs */}
            {activeJobs > 0 && (
              <div className="hidden items-center gap-2 md:flex">
                <Activity className="h-4 w-4 animate-pulse text-warning" />
                <div>
                  <div className="text-sm font-semibold text-warning">{activeJobs}</div>
                  <div className="text-xs text-text-muted">Active Jobs</div>
                </div>
              </div>
            )}
          </div>

          {/* Right side */}
          <div className="hidden items-center gap-2 lg:flex">
            {lastUpdated && (
              <span className="text-xs text-text-muted">
                Updated {lastUpdated}
              </span>
            )}
            <div className="rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-xs font-medium text-accent">
              v1.0.0
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
