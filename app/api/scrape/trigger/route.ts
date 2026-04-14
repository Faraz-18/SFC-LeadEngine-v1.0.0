import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest): Promise<NextResponse> {
  let body: { country?: string; city?: string; industry?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const { country, city, industry } = body;
  if (!country || !city || !industry) {
    return NextResponse.json(
      { error: 'country, city, and industry are required.' },
      { status: 400 }
    );
  }

  // Insert a pending job; the standalone scraper cron process picks it up on its next cycle.
  const { data: job, error } = await supabaseAdmin
    .from('scrape_jobs')
    .insert({
      country,
      city,
      industry,
      source: 'manual_trigger',
      status: 'pending',
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    message: 'Scrape job queued. The scraper process will pick it up on the next cycle.',
    job_id: job.id,
    country,
    city,
    industry,
  });
}
