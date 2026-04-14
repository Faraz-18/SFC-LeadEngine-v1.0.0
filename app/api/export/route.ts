import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { escapeCSV } from '@/lib/utils';
import type { Lead, SearchFilters } from '@/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CSV_HEADERS = [
  'Full Name', 'Designation', 'Company', 'Industry',
  'Email', 'Phone', 'WhatsApp', 'Country', 'City',
  'Website', 'LinkedIn', 'Twitter', 'Facebook', 'Instagram', 'YouTube',
  'Company Size', 'Revenue Estimate', 'Founded Year', 'Address',
  'Verified', 'Source', 'Scraped At',
];

export async function GET(req: NextRequest): Promise<NextResponse> {
  const p = req.nextUrl.searchParams;

  const filters: SearchFilters = {
    industry: p.get('industry') ?? undefined,
    designation: p.get('designation') ?? undefined,
    country: p.get('country') ?? undefined,
    city: p.get('city') ?? undefined,
    company: p.get('company') ?? undefined,
    company_size: p.get('company_size') ?? undefined,
    verified_only: p.get('verified_only') === 'true',
  };

  let query = supabaseAdmin.from('leads').select('*').order('created_at', { ascending: false });

  if (filters.industry) query = query.ilike('industry', `%${filters.industry}%`);
  if (filters.designation) query = query.ilike('designation', `%${filters.designation}%`);
  if (filters.country) query = query.ilike('country', `%${filters.country}%`);
  if (filters.city) query = query.ilike('city', `%${filters.city}%`);
  if (filters.company) query = query.ilike('company', `%${filters.company}%`);
  if (filters.company_size) query = query.eq('company_size', filters.company_size);
  if (filters.verified_only) query = query.eq('verified', true);

  const { data, error } = await query.limit(50000);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const leads: Lead[] = data ?? [];
  const rows: string[] = [CSV_HEADERS.join(',')];

  for (const lead of leads) {
    rows.push(
      [
        escapeCSV(lead.full_name),
        escapeCSV(lead.designation),
        escapeCSV(lead.company),
        escapeCSV(lead.industry),
        escapeCSV(lead.email),
        escapeCSV(lead.phone),
        escapeCSV(lead.whatsapp),
        escapeCSV(lead.country),
        escapeCSV(lead.city),
        escapeCSV(lead.website),
        escapeCSV(lead.linkedin),
        escapeCSV(lead.twitter),
        escapeCSV(lead.facebook),
        escapeCSV(lead.instagram),
        escapeCSV(lead.youtube),
        escapeCSV(lead.company_size),
        escapeCSV(lead.revenue_estimate),
        escapeCSV(lead.founded_year),
        escapeCSV(lead.address),
        escapeCSV(lead.verified ? 'Yes' : 'No'),
        escapeCSV(lead.source),
        escapeCSV(lead.scraped_at),
      ].join(',')
    );
  }

  const csv = rows.join('\n');
  const filename = `sfc-leads-${new Date().toISOString().split('T')[0]}.csv`;

  return new NextResponse(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  });
}
