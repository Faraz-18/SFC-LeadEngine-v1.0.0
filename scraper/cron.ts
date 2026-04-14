// ============================================================
// SFC LeadEngine — Cron Scheduler (runs forever, every 4h)
// ============================================================
import * as cron from 'node-cron';
import { createClient } from '@supabase/supabase-js';
import * as fs from 'fs';
import * as path from 'path';
import { ScraperEngine } from './engine';
import { runEnrichmentCycle } from './enricher';
import { COUNTRIES_WITH_CITIES, INDUSTRIES, SCRAPER_SOURCES } from './targets';
import { scrapeAllJobBoards } from './modules/job-boards';
import { scrapeAllRegistries } from './modules/registries';
import type { ScrapeJob } from '../types/index';

// ─── DOTENV LOAD ─────────────────────────────────────────────
const envPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, 'utf-8').split('\n');
  for (const line of lines) {
    const [key, ...vals] = line.split('=');
    if (key && vals.length) process.env[key.trim()] = vals.join('=').trim().replace(/^["']|["']$/g, '');
  }
}

// ─── LOG FILE ────────────────────────────────────────────────
const LOG_DIR = path.resolve(process.cwd(), 'logs');
if (!fs.existsSync(LOG_DIR)) fs.mkdirSync(LOG_DIR, { recursive: true });
const LOG_FILE = path.join(LOG_DIR, 'scraper.log');

function log(msg: string): void {
  const line = `[${new Date().toISOString()}] ${msg}`;
  process.stdout.write(line + '\n');
  fs.appendFileSync(LOG_FILE, line + '\n');
}

// ─── SUPABASE CLIENT ─────────────────────────────────────────
function getDB() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL ?? '';
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
  if (!url || !key) throw new Error('Missing Supabase credentials.');
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

// ─── JOB TRACKER ─────────────────────────────────────────────
async function getOrCreateJob(
  db: ReturnType<typeof getDB>,
  country: string,
  city: string,
  industry: string,
  source: string
): Promise<ScrapeJob | null> {
  // Check if already completed
  const { data: existing } = await db
    .from('scrape_jobs')
    .select('*')
    .eq('country', country)
    .eq('city', city)
    .eq('industry', industry)
    .eq('source', source)
    .eq('status', 'completed')
    .maybeSingle();

  if (existing) return null; // Already done, skip

  // Check if there's a pending/running one to resume
  const { data: pending } = await db
    .from('scrape_jobs')
    .select('*')
    .eq('country', country)
    .eq('city', city)
    .eq('industry', industry)
    .eq('source', source)
    .in('status', ['pending', 'running', 'failed'])
    .maybeSingle();

  if (pending) return pending as ScrapeJob;

  // Create new job
  const { data: created } = await db
    .from('scrape_jobs')
    .insert({ country, city, industry, source, status: 'pending' })
    .select()
    .single();

  return created as ScrapeJob;
}

async function markJobRunning(db: ReturnType<typeof getDB>, jobId: string): Promise<void> {
  await db.from('scrape_jobs').update({ status: 'running', started_at: new Date().toISOString() }).eq('id', jobId);
}

async function markJobDone(
  db: ReturnType<typeof getDB>,
  jobId: string,
  found: number,
  inserted: number
): Promise<void> {
  await db.from('scrape_jobs').update({
    status: 'completed',
    records_found: found,
    records_inserted: inserted,
    completed_at: new Date().toISOString(),
  }).eq('id', jobId);
}

async function markJobFailed(db: ReturnType<typeof getDB>, jobId: string): Promise<void> {
  await db.from('scrape_jobs').update({ status: 'failed', completed_at: new Date().toISOString() }).eq('id', jobId);
}

// ─── MAIN SCRAPE LOOP ────────────────────────────────────────
async function runScraperCycle(): Promise<void> {
  log('=== Scraper cycle starting ===');
  const db = getDB();
  const engine = new ScraperEngine();

  try {
    await engine.initialize();
    log('Browser initialized.');

    let totalFound = 0;
    let totalInserted = 0;
    let jobsRun = 0;

    for (const { country, cities } of COUNTRIES_WITH_CITIES) {
      for (const city of cities) {
        for (const industry of INDUSTRIES) {
          // Use first source per job for simplicity; full source loop can run in extended mode
          const source = SCRAPER_SOURCES[jobsRun % SCRAPER_SOURCES.length];

          const job = await getOrCreateJob(db, country, city, industry, source).catch(() => null);
          if (!job) continue; // Already completed

          await markJobRunning(db, job.id).catch(() => {});

          try {
            log(`Scraping: ${country}/${city}/${industry} [${source}]`);
            const { found, inserted } = await engine.scrape(country, city, industry);

            totalFound += found;
            totalInserted += inserted;
            jobsRun++;

            await markJobDone(db, job.id, found, inserted).catch(() => {});
            log(`Done: found=${found}, inserted=${inserted}, total_inserted=${totalInserted}`);
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            log(`Failed: ${country}/${city}/${industry} — ${msg}`);
            await markJobFailed(db, job.id).catch(() => {});
          }

          // Small sleep between each scrape target
          await new Promise((r) => setTimeout(r, 500));
        }
      }
    }

    log(`=== Cycle complete: ${jobsRun} jobs, ${totalFound} found, ${totalInserted} inserted ===`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    log(`Fatal error in cycle: ${msg}`);
  } finally {
    await engine.close().catch(() => {});
    log('Browser closed.');
  }
}

// ─── MANUAL TRIGGER (for API use) ────────────────────────────
export async function triggerScrape(country: string, city: string, industry: string): Promise<{ found: number; inserted: number }> {
  const engine = new ScraperEngine();
  await engine.initialize();
  try {
    return await engine.scrape(country, city, industry);
  } finally {
    await engine.close();
  }
}

// ─── JOB BOARD + REGISTRY CYCLE ─────────────────────────────
async function runJobBoardCycle(): Promise<void> {
  log('=== Job board cycle starting ===');
  const db = getDB();

  const sampleTargets = [
    { industry: 'Technology', city: 'San Francisco', country: 'United States' },
    { industry: 'Finance', city: 'New York', country: 'United States' },
    { industry: 'Healthcare', city: 'London', country: 'United Kingdom' },
    { industry: 'Marketing', city: 'Dubai', country: 'UAE' },
    { industry: 'Real Estate', city: 'Sydney', country: 'Australia' },
  ];

  for (const target of sampleTargets) {
    try {
      const leads = await scrapeAllJobBoards(target.industry, target.city, target.country);
      log(`Job boards: ${leads.length} leads for ${target.industry}/${target.city}`);

      if (leads.length > 0) {
        await db.from('leads').upsert(
          leads.map((l) => ({
            ...l,
            scraped_at: new Date().toISOString(),
            confidence_score: 30,
            sources: [l.source ?? 'job_boards'],
          })),
          { onConflict: 'email', ignoreDuplicates: true }
        );
      }
    } catch (err) {
      log(`Job board cycle error: ${err}`);
    }
  }
  log('=== Job board cycle complete ===');
}

// ─── SCHEDULER ───────────────────────────────────────────────
const CRON_INTERVAL = process.env.SCRAPER_CRON_INTERVAL ?? '0 */4 * * *';
const ENRICH_INTERVAL = process.env.ENRICHER_CRON_INTERVAL ?? '0 */2 * * *';
const JOB_BOARD_INTERVAL = process.env.JOB_BOARD_CRON_INTERVAL ?? '0 */6 * * *';

log('SFC LeadEngine starting (Discovery + Enrichment + Job Boards)...');
log(`Discovery cron: ${CRON_INTERVAL}`);
log(`Enrichment cron: ${ENRICH_INTERVAL}`);
log(`Job board cron: ${JOB_BOARD_INTERVAL}`);

// Run discovery immediately on start
runScraperCycle().catch((err) => log(`Startup discovery error: ${err}`));

// Run enrichment 2 min after start (let discovery populate some data first)
setTimeout(() => {
  runEnrichmentCycle(20).catch((err) => log(`Startup enrichment error: ${err}`));
}, 2 * 60 * 1000);

// Run job boards 5 min after start
setTimeout(() => {
  runJobBoardCycle().catch((err) => log(`Startup job board error: ${err}`));
}, 5 * 60 * 1000);

// Schedule discovery every 4 hours
cron.schedule(CRON_INTERVAL, () => {
  log('Discovery cron triggered.');
  runScraperCycle().catch((err) => log(`Discovery cron error: ${err}`));
});

// Schedule enrichment every 2 hours
cron.schedule(ENRICH_INTERVAL, () => {
  log('Enrichment cron triggered.');
  runEnrichmentCycle(30).catch((err) => log(`Enrichment cron error: ${err}`));
});

// Schedule job boards every 6 hours
cron.schedule(JOB_BOARD_INTERVAL, () => {
  log('Job board cron triggered.');
  runJobBoardCycle().catch((err) => log(`Job board cron error: ${err}`));
});

// Keep process alive
process.on('SIGINT', () => { log('SIGINT received — shutting down.'); process.exit(0); });
process.on('SIGTERM', () => { log('SIGTERM received — shutting down.'); process.exit(0); });
