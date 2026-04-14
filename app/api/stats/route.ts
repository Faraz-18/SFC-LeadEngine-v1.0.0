import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import type { StatsResponse } from '@/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(): Promise<NextResponse> {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
  const weekStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const [
    totalResult,
    todayResult,
    weekResult,
    countryResult,
    designationResult,
    industryResult,
    activeJobsResult,
    recentJobsResult,
  ] = await Promise.all([
    supabaseAdmin.from('leads').select('*', { count: 'exact', head: true }),
    supabaseAdmin.from('leads').select('*', { count: 'exact', head: true }).gte('created_at', todayStart),
    supabaseAdmin.from('leads').select('*', { count: 'exact', head: true }).gte('created_at', weekStart),
    supabaseAdmin.rpc('get_leads_by_country'),
    supabaseAdmin.rpc('get_leads_by_designation'),
    supabaseAdmin.rpc('get_leads_by_industry'),
    supabaseAdmin.from('scrape_jobs').select('*', { count: 'exact', head: true }).eq('status', 'running'),
    supabaseAdmin.from('scrape_jobs').select('*').order('started_at', { ascending: false }).limit(20),
  ]);

  // Fallback for RPC functions — use direct queries if RPCs don't exist yet
  const byCountry = countryResult.data ?? await fallbackCountryStats();
  const byDesignation = designationResult.data ?? await fallbackDesignationStats();
  const byIndustry = industryResult.data ?? await fallbackIndustryStats();

  const response: StatsResponse = {
    total: totalResult.count ?? 0,
    today: todayResult.count ?? 0,
    week: weekResult.count ?? 0,
    by_country: byCountry,
    by_designation: byDesignation,
    by_industry: byIndustry,
    active_jobs: activeJobsResult.count ?? 0,
    recent_jobs: (recentJobsResult.data ?? []) as StatsResponse['recent_jobs'],
  };

  return NextResponse.json(response);
}

async function fallbackCountryStats() {
  const { data } = await supabaseAdmin
    .from('leads')
    .select('country')
    .not('country', 'is', null)
    .limit(10000);

  const counts: Record<string, number> = {};
  for (const row of data ?? []) {
    if (row.country) counts[row.country] = (counts[row.country] ?? 0) + 1;
  }
  return Object.entries(counts)
    .map(([country, count]) => ({ country, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);
}

async function fallbackDesignationStats() {
  const { data } = await supabaseAdmin
    .from('leads')
    .select('designation')
    .not('designation', 'is', null)
    .limit(10000);

  const counts: Record<string, number> = {};
  for (const row of data ?? []) {
    if (row.designation) counts[row.designation] = (counts[row.designation] ?? 0) + 1;
  }
  return Object.entries(counts)
    .map(([designation, count]) => ({ designation, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);
}

async function fallbackIndustryStats() {
  const { data } = await supabaseAdmin
    .from('leads')
    .select('industry')
    .not('industry', 'is', null)
    .limit(10000);

  const counts: Record<string, number> = {};
  for (const row of data ?? []) {
    if (row.industry) counts[row.industry] = (counts[row.industry] ?? 0) + 1;
  }
  return Object.entries(counts)
    .map(([industry, count]) => ({ industry, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);
}
