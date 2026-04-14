import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import ExcelJS from 'exceljs';
import type { Lead, SearchFilters } from '@/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest): Promise<NextResponse> {
  let filters: SearchFilters;
  try {
    filters = (await req.json()) as SearchFilters;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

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

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'SFC LeadEngine';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Leads', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  sheet.columns = [
    { header: 'Full Name', key: 'full_name', width: 22 },
    { header: 'Designation', key: 'designation', width: 18 },
    { header: 'Company', key: 'company', width: 25 },
    { header: 'Industry', key: 'industry', width: 16 },
    { header: 'Email', key: 'email', width: 28 },
    { header: 'Phone', key: 'phone', width: 18 },
    { header: 'WhatsApp', key: 'whatsapp', width: 18 },
    { header: 'Country', key: 'country', width: 16 },
    { header: 'City', key: 'city', width: 16 },
    { header: 'Website', key: 'website', width: 30 },
    { header: 'LinkedIn', key: 'linkedin', width: 30 },
    { header: 'Twitter', key: 'twitter', width: 25 },
    { header: 'Facebook', key: 'facebook', width: 25 },
    { header: 'Instagram', key: 'instagram', width: 25 },
    { header: 'YouTube', key: 'youtube', width: 25 },
    { header: 'Company Size', key: 'company_size', width: 14 },
    { header: 'Revenue', key: 'revenue_estimate', width: 16 },
    { header: 'Founded', key: 'founded_year', width: 10 },
    { header: 'Address', key: 'address', width: 35 },
    { header: 'Verified', key: 'verified', width: 10 },
    { header: 'Source', key: 'source', width: 16 },
    { header: 'Scraped At', key: 'scraped_at', width: 20 },
  ];

  // Style header row
  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
  headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF3B82F6' } };
  headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
  headerRow.height = 22;

  for (const lead of leads) {
    const row = sheet.addRow({
      full_name: lead.full_name ?? '',
      designation: lead.designation ?? '',
      company: lead.company ?? '',
      industry: lead.industry ?? '',
      email: lead.email ?? '',
      phone: lead.phone ?? '',
      whatsapp: lead.whatsapp ?? '',
      country: lead.country ?? '',
      city: lead.city ?? '',
      website: lead.website ?? '',
      linkedin: lead.linkedin ?? '',
      twitter: lead.twitter ?? '',
      facebook: lead.facebook ?? '',
      instagram: lead.instagram ?? '',
      youtube: lead.youtube ?? '',
      company_size: lead.company_size ?? '',
      revenue_estimate: lead.revenue_estimate ?? '',
      founded_year: lead.founded_year ?? '',
      address: lead.address ?? '',
      verified: lead.verified ? 'Yes' : 'No',
      source: lead.source ?? '',
      scraped_at: lead.scraped_at ? new Date(lead.scraped_at).toLocaleDateString() : '',
    });

    if (lead.verified) {
      row.getCell('verified').font = { color: { argb: 'FF22C55E' }, bold: true };
    }

    // Alternating row colors
    if (row.number % 2 === 0) {
      row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
    }
  }

  // Add auto-filter
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: sheet.columnCount },
  };

  const buffer = await workbook.xlsx.writeBuffer();
  const filename = `sfc-leads-${new Date().toISOString().split('T')[0]}.xlsx`;

  return new NextResponse(buffer, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  });
}
