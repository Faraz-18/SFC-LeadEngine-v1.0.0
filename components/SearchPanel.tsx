'use client';

import { useState, useRef, useEffect } from 'react';
import { Search, RotateCcw, Zap, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { COUNTRIES_WITH_CITIES, INDUSTRIES, DESIGNATIONS } from '@/scraper/targets';
import type { SearchFilters } from '@/types';

const COMPANY_SIZES = ['1-10', '11-50', '51-200', '200+'];
const COUNTRY_LIST = COUNTRIES_WITH_CITIES.map((c) => c.country).sort();

interface SearchPanelProps {
  onSearch: (filters: SearchFilters) => void;
  loading: boolean;
}

export default function SearchPanel({ onSearch, loading }: SearchPanelProps) {
  const [filters, setFilters] = useState<SearchFilters>({
    industry: '',
    designation: '',
    country: '',
    city: '',
    company: '',
    company_size: '',
    verified_only: false,
    page: 1,
    limit: 50,
  });

  const [industrySuggestions, setIndustrySuggestions] = useState<string[]>([]);
  const [showIndustrySuggest, setShowIndustrySuggest] = useState(false);
  const [citySuggestions, setCitySuggestions] = useState<string[]>([]);
  const [showCitySuggest, setShowCitySuggest] = useState(false);
  const industryRef = useRef<HTMLDivElement>(null);
  const cityRef = useRef<HTMLDivElement>(null);

  // Close dropdowns on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (industryRef.current && !industryRef.current.contains(e.target as Node)) {
        setShowIndustrySuggest(false);
      }
      if (cityRef.current && !cityRef.current.contains(e.target as Node)) {
        setShowCitySuggest(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleIndustryInput = (val: string) => {
    setFilters((f) => ({ ...f, industry: val }));
    if (val.length > 0) {
      const matches = INDUSTRIES.filter((i) => i.toLowerCase().startsWith(val.toLowerCase()));
      setIndustrySuggestions(matches);
      setShowIndustrySuggest(matches.length > 0);
    } else {
      setShowIndustrySuggest(false);
    }
  };

  const handleCountryChange = (val: string) => {
    setFilters((f) => ({ ...f, country: val, city: '' }));
    setCitySuggestions([]);
  };

  const handleCityInput = (val: string) => {
    setFilters((f) => ({ ...f, city: val }));
    if (val.length > 0 && filters.country) {
      const countryCities =
        COUNTRIES_WITH_CITIES.find((c) => c.country === filters.country)?.cities ?? [];
      const matches = countryCities.filter((c) => c.toLowerCase().includes(val.toLowerCase()));
      setCitySuggestions(matches.slice(0, 8));
      setShowCitySuggest(matches.length > 0);
    } else {
      setShowCitySuggest(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearch({ ...filters, page: 1 });
  };

  const handleReset = () => {
    const empty: SearchFilters = {
      industry: '',
      designation: '',
      country: '',
      city: '',
      company: '',
      company_size: '',
      verified_only: false,
      page: 1,
      limit: 50,
    };
    setFilters(empty);
    onSearch(empty);
  };

  return (
    <div className="rounded-xl border border-border bg-surface p-6 shadow-card">
      <form onSubmit={handleSubmit}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">

          {/* Industry */}
          <div ref={industryRef} className="relative">
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-text-muted">
              Industry
            </label>
            <input
              type="text"
              placeholder="e.g. Dental, Tech, Legal…"
              value={filters.industry}
              onChange={(e) => handleIndustryInput(e.target.value)}
              onFocus={() => filters.industry && setShowIndustrySuggest(true)}
              className="input-field"
            />
            {showIndustrySuggest && (
              <div className="absolute left-0 right-0 top-full z-20 mt-1 rounded-lg border border-border bg-surface-2 py-1 shadow-card-hover">
                {industrySuggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      setFilters((f) => ({ ...f, industry: s }));
                      setShowIndustrySuggest(false);
                    }}
                    className="block w-full px-3 py-2 text-left text-sm text-text-primary hover:bg-surface-3"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Designation */}
          <div className="relative">
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-text-muted">
              Designation
            </label>
            <div className="relative">
              <select
                value={filters.designation}
                onChange={(e) => setFilters((f) => ({ ...f, designation: e.target.value }))}
                className="input-field appearance-none pr-8"
              >
                <option value="">All Designations</option>
                {DESIGNATIONS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
                <option value="custom">Custom…</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
            </div>
          </div>

          {/* Country */}
          <div className="relative">
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-text-muted">
              Country
            </label>
            <div className="relative">
              <select
                value={filters.country}
                onChange={(e) => handleCountryChange(e.target.value)}
                className="input-field appearance-none pr-8"
              >
                <option value="">All Countries</option>
                {COUNTRY_LIST.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
            </div>
          </div>

          {/* City */}
          <div ref={cityRef} className="relative">
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-text-muted">
              City
            </label>
            <input
              type="text"
              placeholder="e.g. New York, Dubai…"
              value={filters.city}
              onChange={(e) => handleCityInput(e.target.value)}
              className="input-field"
            />
            {showCitySuggest && (
              <div className="absolute left-0 right-0 top-full z-20 mt-1 rounded-lg border border-border bg-surface-2 py-1 shadow-card-hover">
                {citySuggestions.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      setFilters((f) => ({ ...f, city: c }));
                      setShowCitySuggest(false);
                    }}
                    className="block w-full px-3 py-2 text-left text-sm text-text-primary hover:bg-surface-3"
                  >
                    {c}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Company */}
          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-text-muted">
              Company Name
            </label>
            <input
              type="text"
              placeholder="Optional"
              value={filters.company}
              onChange={(e) => setFilters((f) => ({ ...f, company: e.target.value }))}
              className="input-field"
            />
          </div>

          {/* Company Size */}
          <div className="relative">
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-text-muted">
              Company Size
            </label>
            <div className="relative">
              <select
                value={filters.company_size}
                onChange={(e) => setFilters((f) => ({ ...f, company_size: e.target.value }))}
                className="input-field appearance-none pr-8"
              >
                <option value="">Any Size</option>
                {COMPANY_SIZES.map((s) => (
                  <option key={s} value={s}>{s} employees</option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
            </div>
          </div>

          {/* Verified only toggle */}
          <div className="flex items-end">
            <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-border bg-surface-2 px-4 py-2.5 transition hover:border-accent/50">
              <div className="relative">
                <input
                  type="checkbox"
                  checked={filters.verified_only ?? false}
                  onChange={(e) => setFilters((f) => ({ ...f, verified_only: e.target.checked }))}
                  className="sr-only"
                />
                <div className={cn(
                  'h-5 w-9 rounded-full transition-colors duration-200',
                  filters.verified_only ? 'bg-accent' : 'bg-surface-3'
                )}>
                  <div className={cn(
                    'h-4 w-4 translate-y-0.5 rounded-full bg-white shadow transition-transform duration-200',
                    filters.verified_only ? 'translate-x-4' : 'translate-x-0.5'
                  )} />
                </div>
              </div>
              <span className="text-sm text-text-primary">Verified Emails Only</span>
            </label>
          </div>

          {/* Results per page */}
          <div className="relative">
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-text-muted">
              Per Page
            </label>
            <div className="relative">
              <select
                value={filters.limit}
                onChange={(e) => setFilters((f) => ({ ...f, limit: Number(e.target.value) }))}
                className="input-field appearance-none pr-8"
              >
                {[25, 50, 100, 200].map((n) => (
                  <option key={n} value={n}>{n} results</option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
            </div>
          </div>
        </div>

        {/* Action buttons */}
        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <button
            type="submit"
            disabled={loading}
            className={cn(
              'flex flex-1 items-center justify-center gap-2 rounded-lg px-6 py-3 text-sm font-semibold text-white transition-all duration-200',
              'bg-accent hover:bg-accent-hover focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 focus:ring-offset-surface',
              'shadow-accent hover:shadow-accent-lg',
              'animate-glow-blue disabled:animate-none disabled:opacity-60'
            )}
          >
            {loading ? (
              <>
                <svg className="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Searching…
              </>
            ) : (
              <>
                <Zap className="h-4 w-4" />
                FIND LEADS
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="flex items-center justify-center gap-2 rounded-lg border border-border bg-surface-2 px-5 py-3 text-sm font-medium text-text-secondary transition hover:border-border-bright hover:text-text-primary"
          >
            <RotateCcw className="h-4 w-4" />
            RESET
          </button>
        </div>
      </form>
    </div>
  );
}
