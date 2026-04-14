'use client';

import { useState, useCallback } from 'react';
import {
  Copy, ExternalLink, CheckCircle, ChevronUp, ChevronDown,
  Download, FileSpreadsheet, Mail, Phone, ChevronLeft, ChevronRight,
} from 'lucide-react';
import { cn, formatDate, formatNumber, buildSearchParams } from '@/lib/utils';
import type { Lead, SearchFilters } from '@/types';

interface ResultsTableProps {
  leads: Lead[];
  total: number;
  page: number;
  pages: number;
  queryTimeMs: number;
  filters: SearchFilters;
  loading: boolean;
  onPageChange: (page: number) => void;
  onSortChange: (col: string, order: 'asc' | 'desc') => void;
  sortBy: string;
  sortOrder: 'asc' | 'desc';
}

const COLUMNS = [
  { key: 'full_name', label: 'Name', sortable: true },
  { key: 'designation', label: 'Designation', sortable: true },
  { key: 'company', label: 'Company', sortable: true },
  { key: 'industry', label: 'Industry', sortable: true },
  { key: 'email', label: 'Email', sortable: true },
  { key: 'phone', label: 'Phone', sortable: false },
  { key: 'country', label: 'Country', sortable: true },
  { key: 'city', label: 'City', sortable: true },
  { key: 'website', label: 'Website', sortable: false },
  { key: 'linkedin', label: 'LinkedIn', sortable: false },
  { key: 'source', label: 'Source', sortable: false },
  { key: 'verified', label: 'Verified', sortable: false },
  { key: 'created_at', label: 'Date', sortable: true },
] as const;

function CopyBtn({ value, title }: { value: string | null; title: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    if (!value) return;
    navigator.clipboard.writeText(value).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };
  if (!value) return null;
  return (
    <button onClick={copy} title={title} className="ml-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
      {copied
        ? <CheckCircle className="h-3.5 w-3.5 text-success" />
        : <Copy className="h-3.5 w-3.5 text-text-muted hover:text-accent" />}
    </button>
  );
}

function LinkBtn({ href }: { href: string | null }) {
  if (!href) return null;
  const url = href.startsWith('http') ? href : `https://${href}`;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer"
      className="ml-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
      <ExternalLink className="h-3.5 w-3.5 text-text-muted hover:text-accent" />
    </a>
  );
}

function SkeletonRow() {
  return (
    <tr>
      {COLUMNS.map((c) => (
        <td key={c.key} className="px-3 py-3">
          <div className="h-3.5 animate-shimmer rounded bg-surface-3"
            style={{ backgroundImage: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.04), transparent)', backgroundSize: '200% 100%' }} />
        </td>
      ))}
    </tr>
  );
}

export default function ResultsTable({
  leads, total, page, pages, queryTimeMs, filters,
  loading, onPageChange, onSortChange, sortBy, sortOrder,
}: ResultsTableProps) {
  const [copiedAll, setCopiedAll] = useState(false);

  const copyAllEmails = useCallback(() => {
    const emails = leads.map((l) => l.email).filter(Boolean).join('\n');
    navigator.clipboard.writeText(emails).then(() => {
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 2000);
    });
  }, [leads]);

  const exportCSV = () => {
    const params = buildSearchParams({ ...filters, limit: 50000 });
    window.open(`/api/export?${params.toString()}`, '_blank');
  };

  const exportExcel = async () => {
    const res = await fetch('/api/export/excel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...filters, limit: 50000 }),
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sfc-leads-${new Date().toISOString().split('T')[0]}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const toggleSort = (col: string) => {
    if (sortBy === col) {
      onSortChange(col, sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      onSortChange(col, 'desc');
    }
  };

  const SortIcon = ({ col }: { col: string }) => {
    if (sortBy !== col) return <ChevronDown className="ml-1 h-3 w-3 text-text-muted opacity-50" />;
    return sortOrder === 'asc'
      ? <ChevronUp className="ml-1 h-3 w-3 text-accent" />
      : <ChevronDown className="ml-1 h-3 w-3 text-accent" />;
  };

  const start = (page - 1) * (filters.limit ?? 50) + 1;
  const end = Math.min(page * (filters.limit ?? 50), total);

  return (
    <div className="rounded-xl border border-border bg-surface shadow-card">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-text-primary">
            {formatNumber(total)} leads found
          </span>
          <span className="text-xs text-text-muted">in {queryTimeMs}ms</span>
          {total > 0 && (
            <span className="text-xs text-text-muted">
              (showing {formatNumber(start)}–{formatNumber(end)})
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={copyAllEmails}
            className="flex items-center gap-1.5 rounded-lg border border-border bg-surface-2 px-3 py-1.5 text-xs font-medium text-text-secondary transition hover:border-accent/50 hover:text-accent"
          >
            {copiedAll ? <CheckCircle className="h-3.5 w-3.5 text-success" /> : <Mail className="h-3.5 w-3.5" />}
            Copy All Emails
          </button>
          <button
            onClick={exportCSV}
            className="flex items-center gap-1.5 rounded-lg border border-border bg-surface-2 px-3 py-1.5 text-xs font-medium text-text-secondary transition hover:border-accent/50 hover:text-accent"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            onClick={exportExcel}
            className="flex items-center gap-1.5 rounded-lg border border-border bg-surface-2 px-3 py-1.5 text-xs font-medium text-text-secondary transition hover:border-accent/50 hover:text-accent"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Export Excel
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1200px] text-sm">
          <thead>
            <tr className="border-b border-border bg-surface-2">
              <th className="px-3 py-2.5 text-left text-xs font-medium uppercase tracking-wider text-text-muted w-10">#</th>
              {COLUMNS.map((col) => (
                <th
                  key={col.key}
                  className={cn(
                    'px-3 py-2.5 text-left text-xs font-medium uppercase tracking-wider text-text-muted',
                    col.sortable && 'cursor-pointer select-none hover:text-text-primary'
                  )}
                  onClick={() => col.sortable && toggleSort(col.key)}
                >
                  <span className="flex items-center">
                    {col.label}
                    {col.sortable && <SortIcon col={col.key} />}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {loading
              ? Array.from({ length: 8 }).map((_, i) => <SkeletonRow key={i} />)
              : leads.length === 0
                ? (
                  <tr>
                    <td colSpan={COLUMNS.length + 1} className="px-4 py-16 text-center text-text-muted">
                      No leads found. Adjust your filters and search again.
                    </td>
                  </tr>
                )
                : leads.map((lead, i) => (
                  <tr key={lead.id}
                    className="group transition-colors hover:bg-surface-2 animate-fade-in">
                    <td className="px-3 py-2.5 text-xs text-text-muted tabular-nums">
                      {start + i}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="font-medium text-text-primary">{lead.full_name ?? '—'}</span>
                    </td>
                    <td className="px-3 py-2.5">
                      {lead.designation
                        ? <span className="rounded-full bg-accent/10 px-2 py-0.5 text-xs text-accent">{lead.designation}</span>
                        : <span className="text-text-muted">—</span>}
                    </td>
                    <td className="px-3 py-2.5 font-medium text-text-primary">{lead.company ?? '—'}</td>
                    <td className="px-3 py-2.5 text-text-secondary">{lead.industry ?? '—'}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center">
                        <span className="max-w-[180px] truncate text-accent">{lead.email ?? '—'}</span>
                        <CopyBtn value={lead.email} title="Copy email" />
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center">
                        <span className="text-text-secondary">{lead.phone ?? '—'}</span>
                        <CopyBtn value={lead.phone} title="Copy phone" />
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-text-secondary">{lead.country ?? '—'}</td>
                    <td className="px-3 py-2.5 text-text-secondary">{lead.city ?? '—'}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center">
                        {lead.website
                          ? <span className="max-w-[120px] truncate text-xs text-text-muted">{lead.website.replace(/^https?:\/\//, '')}</span>
                          : <span className="text-text-muted">—</span>}
                        <LinkBtn href={lead.website} />
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      {lead.linkedin ? (
                        <div className="flex items-center gap-1">
                          <span className="text-xs text-text-muted">in</span>
                          <LinkBtn href={lead.linkedin} />
                        </div>
                      ) : <span className="text-text-muted">—</span>}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="rounded-full bg-surface-3 px-2 py-0.5 text-xs text-text-muted">
                        {lead.source?.replace(/_/g, ' ') ?? '—'}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      {lead.verified
                        ? <span className="flex items-center gap-1 text-xs font-medium text-success"><CheckCircle className="h-3.5 w-3.5" /> Yes</span>
                        : <span className="text-xs text-text-muted">—</span>}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-text-muted">
                      {lead.created_at ? formatDate(lead.created_at) : '—'}
                    </td>
                  </tr>
                ))
            }
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {pages > 1 && (
        <div className="flex items-center justify-between border-t border-border px-4 py-3">
          <span className="text-xs text-text-muted">
            Page {page} of {formatNumber(pages)}
          </span>
          <div className="flex items-center gap-1">
            <button
              onClick={() => onPageChange(1)}
              disabled={page === 1}
              className="pagination-btn">«</button>
            <button
              onClick={() => onPageChange(page - 1)}
              disabled={page === 1}
              className="pagination-btn">
              <ChevronLeft className="h-4 w-4" />
            </button>
            {Array.from({ length: Math.min(5, pages) }, (_, i) => {
              const p = Math.max(1, Math.min(pages - 4, page - 2)) + i;
              return (
                <button key={p} onClick={() => onPageChange(p)}
                  className={cn('pagination-btn', p === page && 'bg-accent text-white border-accent')}>
                  {p}
                </button>
              );
            })}
            <button
              onClick={() => onPageChange(page + 1)}
              disabled={page === pages}
              className="pagination-btn">
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              onClick={() => onPageChange(pages)}
              disabled={page === pages}
              className="pagination-btn">»</button>
          </div>
        </div>
      )}
    </div>
  );
}
