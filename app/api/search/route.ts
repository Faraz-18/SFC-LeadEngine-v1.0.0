import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import type { SearchFilters, SearchResponse } from '@/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest): Promise<NextResponse> {
  const start = Date.now();

  let body: SearchFilters;
  try {
    body = (await req.json()) as SearchFilters;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const {
    industry,
    designation,
    country,
    city,
    company,
    company_size,
    verified_only = false,
    page = 1,
    limit = 50,
    sort_by = 'created_at',
    sort_order = 'desc',
  } = body;

  const safePage = Math.max(1, Number(page));
  const safeLimit = Math.min(200, Math.max(1, Number(limit)));
  const offset = (safePage - 1) * safeLimit;

  const allowedSortColumns = [
    'full_name', 'company', 'designation', 'industry',
    'email', 'country', 'city', 'created_at', 'scraped_at',
  ];
  const safeSort = allowedSortColumns.includes(sort_by) ? sort_by : 'created_at';
  const safeOrder = sort_order === 'asc' ? 'asc' : 'desc';

  let query = supabaseAdmin
    .from('leads')
    .select('*', { count: 'exact' })
    .order(safeSort, { ascending: safeOrder === 'asc' })
    .range(offset, offset + safeLimit - 1);

  if (industry) query = query.ilike('industry', `%${industry}%`);
  if (designation) query = query.ilike('designation', `%${designation}%`);
  if (country) query = query.ilike('country', `%${country}%`);
  if (city) query = query.ilike('city', `%${city}%`);
  if (company) query = query.ilike('company', `%${company}%`);
  if (company_size) query = query.eq('company_size', company_size);
  if (verified_only) query = query.eq('verified', true);

  const { data, error, count } = await query;

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const total = count ?? 0;
  const pages = Math.ceil(total / safeLimit);
  const elapsed = Date.now() - start;

  const response: SearchResponse = {
    leads: data ?? [],
    total,
    page: safePage,
    pages,
    query_time_ms: elapsed,
  };

  return NextResponse.json(response);
}
