'use client';

import { useState, useCallback } from 'react';
import Header from '@/components/Header';
import SearchPanel from '@/components/SearchPanel';
import ResultsTable from '@/components/ResultsTable';
import StatsPanel from '@/components/StatsPanel';
import type { Lead, SearchFilters } from '@/types';

export default function HomePage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(0);
  const [queryTimeMs, setQueryTimeMs] = useState(0);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [sortBy, setSortBy] = useState('created_at');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [activeFilters, setActiveFilters] = useState<SearchFilters>({});

  const doSearch = useCallback(async (filters: SearchFilters, targetPage = 1) => {
    setLoading(true);
    setSearched(true);
    const payload: SearchFilters = {
      ...filters,
      page: targetPage,
      sort_by: sortBy,
      sort_order: sortOrder,
    };

    try {
      const res = await fetch('/api/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        console.error('Search failed:', await res.text());
        return;
      }

      const data = await res.json();
      setLeads(data.leads ?? []);
      setTotal(data.total ?? 0);
      setPage(data.page ?? 1);
      setPages(data.pages ?? 0);
      setQueryTimeMs(data.query_time_ms ?? 0);
      setActiveFilters(filters);
    } catch (err) {
      console.error('Search error:', err);
    } finally {
      setLoading(false);
    }
  }, [sortBy, sortOrder]);

  const handleSearch = useCallback((filters: SearchFilters) => {
    setPage(1);
    doSearch(filters, 1);
  }, [doSearch]);

  const handlePageChange = useCallback((newPage: number) => {
    setPage(newPage);
    doSearch(activeFilters, newPage);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activeFilters, doSearch]);

  const handleSortChange = useCallback((col: string, order: 'asc' | 'desc') => {
    setSortBy(col);
    setSortOrder(order);
    doSearch({ ...activeFilters, sort_by: col, sort_order: order }, page);
  }, [activeFilters, page, doSearch]);

  return (
    <div className="min-h-screen bg-background grid-bg">
      <Header />

      <main className="mx-auto max-w-screen-2xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Hero tagline */}
        <div className="mb-8 text-center">
          <h2 className="text-3xl font-bold tracking-tight text-gradient sm:text-4xl">
            Global B2B Lead Intelligence
          </h2>
          <p className="mt-2 text-sm text-text-muted">
            195 countries · 20 cities each · 19 industries · Automated & always growing
          </p>
        </div>

        {/* Search */}
        <div className="mb-6">
          <SearchPanel onSearch={handleSearch} loading={loading} />
        </div>

        {/* Results */}
        {searched && (
          <div className="mb-8 animate-slide-up">
            <ResultsTable
              leads={leads}
              total={total}
              page={page}
              pages={pages}
              queryTimeMs={queryTimeMs}
              filters={activeFilters}
              loading={loading}
              onPageChange={handlePageChange}
              onSortChange={handleSortChange}
              sortBy={sortBy}
              sortOrder={sortOrder}
            />
          </div>
        )}

        {/* Stats Dashboard */}
        <section>
          <div className="mb-4 flex items-center gap-3">
            <h2 className="text-sm font-semibold uppercase tracking-widest text-text-muted">
              Live Dashboard
            </h2>
            <div className="h-px flex-1 bg-border" />
          </div>
          <StatsPanel />
        </section>
      </main>

      <footer className="border-t border-border py-6 text-center text-xs text-text-muted">
        SFC LeadEngine © {new Date().getFullYear()} SyedFarazCorp — For authorized use only.
      </footer>
    </div>
  );
}
