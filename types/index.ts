// ============================================================
// SFC LeadEngine — Core Type Definitions
// ============================================================

export interface Lead {
  id: string;
  full_name: string | null;
  designation: string | null;
  company: string | null;
  industry: string | null;
  email: string | null;
  phone: string | null;
  whatsapp: string | null;
  country: string | null;
  city: string | null;
  website: string | null;
  linkedin: string | null;
  twitter: string | null;
  facebook: string | null;
  instagram: string | null;
  youtube: string | null;
  company_size: string | null;
  revenue_estimate: string | null;
  founded_year: string | null;
  address: string | null;
  verified: boolean;
  source: string | null;
  sources: string[] | null;
  confidence_score: number;
  email_verified: boolean;
  owner_name: string | null;
  raw_data: Record<string, unknown> | null;
  scraped_at: string;
  created_at: string;
}

export interface ScrapedLead {
  full_name?: string;
  designation?: string;
  company?: string;
  industry?: string;
  email?: string;
  phone?: string;
  whatsapp?: string;
  country?: string;
  city?: string;
  website?: string;
  linkedin?: string;
  twitter?: string;
  facebook?: string;
  instagram?: string;
  youtube?: string;
  company_size?: string;
  revenue_estimate?: string;
  founded_year?: string;
  address?: string;
  source?: string;
  sources?: string[];
  confidence_score?: number;
  email_verified?: boolean;
  owner_name?: string;
  raw_data?: Record<string, unknown>;
}

export interface EmailPattern {
  domain: string;
  pattern_index: number;
  sample_email: string;
  confidence: number;
}

export interface EnrichedContact {
  name: string;
  title: string;
  email?: string;
  linkedin_url?: string;
  source: string;
  confidence: number;
}

export interface ScrapeJob {
  id: string;
  country: string | null;
  city: string | null;
  industry: string | null;
  source: string | null;
  status: 'pending' | 'running' | 'completed' | 'failed';
  records_found: number;
  records_inserted: number;
  started_at: string | null;
  completed_at: string | null;
}

export interface SearchFilters {
  industry?: string;
  designation?: string;
  country?: string;
  city?: string;
  company?: string;
  company_size?: string;
  verified_only?: boolean;
  page?: number;
  limit?: number;
  sort_by?: string;
  sort_order?: 'asc' | 'desc';
}

export interface SearchResponse {
  leads: Lead[];
  total: number;
  page: number;
  pages: number;
  query_time_ms: number;
}

export interface StatsResponse {
  total: number;
  today: number;
  week: number;
  by_country: CountryStat[];
  by_designation: DesignationStat[];
  by_industry: IndustryStat[];
  active_jobs: number;
  recent_jobs: ScrapeJob[];
}

export interface CountryStat {
  country: string;
  count: number;
}

export interface DesignationStat {
  designation: string;
  count: number;
}

export interface IndustryStat {
  industry: string;
  count: number;
}

export interface ScraperTarget {
  country: string;
  city: string;
  industry: string;
}

export interface CountryWithCities {
  country: string;
  cities: string[];
}

export type CompanySize = '1-10' | '11-50' | '51-200' | '200+';

export type DesignationOption =
  | 'CEO'
  | 'Founder'
  | 'Co-Founder'
  | 'CTO'
  | 'CMO'
  | 'CFO'
  | 'COO'
  | 'Director'
  | 'Manager'
  | 'Owner'
  | 'President'
  | 'VP'
  | 'Partner'
  | 'Head of'
  | 'Doctor'
  | 'Dentist'
  | 'Lawyer'
  | 'Consultant'
  | string;

export interface TableColumn {
  key: keyof Lead;
  label: string;
  sortable: boolean;
  width?: string;
}

export interface PaginationProps {
  page: number;
  pages: number;
  total: number;
  limit: number;
  onPageChange: (page: number) => void;
}

export interface ExportOptions {
  format: 'csv' | 'excel';
  filters: SearchFilters;
}
