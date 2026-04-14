// ============================================================
// SFC LeadEngine — Enrichment Engine
// Takes discovered companies → finds owner names, emails,
// calculates confidence scores, writes back to Supabase
// ============================================================
import { createClient } from '@supabase/supabase-js';
import * as fs from 'fs';
import * as path from 'path';
import { crawlCompanyWebsite } from './modules/web-crawler';
import { findLinkedInContacts, searchLinkedInPeople } from './modules/linkedin';
import { scrapeAllNewsSources } from './modules/news-crawler';
import { enrichFromGitHub } from './modules/github-crawler';
import {
  detectPatternIndex,
  generateEmail,
  generateAllCandidates,
  verifyBatch,
} from './modules/email-discovery';
import { extractDomain, sleep, randomInt } from '../lib/utils';
import type { Lead, EnrichedContact } from '../types/index';

// ─── LOGGER ──────────────────────────────────────────────────
const LOG_DIR = path.resolve(process.cwd(), 'logs');
if (!fs.existsSync(LOG_DIR)) fs.mkdirSync(LOG_DIR, { recursive: true });
const LOG_FILE = path.join(LOG_DIR, 'enricher.log');

function log(msg: string): void {
  const line = `[${new Date().toISOString()}] [ENRICHER] ${msg}`;
  process.stdout.write(line + '\n');
  fs.appendFileSync(LOG_FILE, line + '\n');
}

// ─── SUPABASE ────────────────────────────────────────────────
function getDB() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL ?? '';
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
  if (!url || !key) throw new Error('Missing Supabase credentials.');
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

// ─── CONFIDENCE CALCULATOR ───────────────────────────────────
function calcConfidence(contact: EnrichedContact, sourceCount: number): number {
  let score = contact.confidence;

  if (contact.email) score += 15;
  if (contact.linkedin_url) score += 10;
  if (sourceCount >= 2) score += 10;
  if (sourceCount >= 3) score += 5;

  // Cap at 100
  return Math.min(100, score);
}

// ─── MERGE CONTACTS: pick best name+title for a lead ─────────
function pickBestContact(contacts: EnrichedContact[]): EnrichedContact | null {
  if (contacts.length === 0) return null;

  // Sort: prefer contacts with email, then linkedin, then highest confidence
  const sorted = [...contacts].sort((a, b) => {
    let aScore = a.confidence;
    let bScore = b.confidence;
    if (a.email) aScore += 20;
    if (b.email) bScore += 20;
    if (a.linkedin_url) aScore += 10;
    if (b.linkedin_url) bScore += 10;
    return bScore - aScore;
  });

  return sorted[0];
}

// ─── EMAIL PATTERN CACHE ─────────────────────────────────────
const emailPatternCache = new Map<string, number>();

async function getOrLearnPattern(db: ReturnType<typeof getDB>, domain: string): Promise<number> {
  if (emailPatternCache.has(domain)) return emailPatternCache.get(domain)!;

  try {
    const { data } = await db
      .from('email_patterns')
      .select('pattern_index')
      .eq('domain', domain)
      .maybeSingle();

    if (data?.pattern_index !== undefined) {
      emailPatternCache.set(domain, data.pattern_index);
      return data.pattern_index;
    }
  } catch {}

  return -1; // Unknown pattern
}

async function savePattern(
  db: ReturnType<typeof getDB>,
  domain: string,
  patternIndex: number,
  sampleEmail: string
): Promise<void> {
  emailPatternCache.set(domain, patternIndex);
  try {
    await db.from('email_patterns').upsert(
      { domain, pattern_index: patternIndex, sample_email: sampleEmail, confidence: 80 },
      { onConflict: 'domain' }
    );
  } catch {}
}

// ─── ENRICH A SINGLE LEAD ────────────────────────────────────
export async function enrichLead(
  db: ReturnType<typeof getDB>,
  lead: Lead
): Promise<void> {
  const companyName = lead.company ?? '';
  const city = lead.city ?? '';
  const country = lead.country ?? '';
  const website = lead.website ?? '';
  const domain = website ? extractDomain(website) : '';

  log(`Enriching: "${companyName}" [${city}, ${country}]`);

  const allContacts: EnrichedContact[] = [];
  const sourceNames: string[] = [];

  // 1. Website crawler — fastest, most reliable for owner names
  if (website) {
    try {
      const { contacts: webContacts, emails: webEmails } = await crawlCompanyWebsite(website);
      allContacts.push(...webContacts);
      if (webContacts.length > 0) sourceNames.push('website');

      // If website has emails and we have contacts, try to learn pattern
      if (webEmails.length > 0 && allContacts.length > 0 && domain) {
        for (const email of webEmails) {
          if (!email.endsWith(`@${domain}`)) continue;
          for (const contact of allContacts) {
            const pi = detectPatternIndex(email, contact.name);
            if (pi >= 0) {
              await savePattern(db, domain, pi, email);
              contact.email = contact.email ?? email;
              break;
            }
          }
        }
      }
    } catch {}
    await sleep(randomInt(500, 1500));
  }

  // 2. LinkedIn (Google dorking) — good for exec names
  try {
    const liContacts = await findLinkedInContacts(companyName, city, country);
    allContacts.push(...liContacts);
    if (liContacts.length > 0) sourceNames.push('linkedin');
  } catch {}
  await sleep(randomInt(1000, 3000));

  // 3. News sources — good for appointment announcements
  try {
    const newsContacts = await scrapeAllNewsSources(companyName, lead.industry ?? undefined);
    allContacts.push(...newsContacts);
    if (newsContacts.length > 0) sourceNames.push('news');
  } catch {}
  await sleep(randomInt(500, 1000));

  // 4. GitHub — only if tech industry
  const techIndustries = ['technology', 'software', 'saas', 'fintech', 'it', 'startup', 'web', 'app'];
  const isTech = techIndustries.some((t) => (lead.industry ?? '').toLowerCase().includes(t));
  if (isTech && domain) {
    try {
      const ghContacts = await enrichFromGitHub(companyName, domain);
      allContacts.push(...ghContacts);
      if (ghContacts.length > 0) sourceNames.push('github');
    } catch {}
    await sleep(randomInt(500, 1000));
  }

  if (allContacts.length === 0) {
    log(`No contacts found for "${companyName}"`);
    return;
  }

  // Pick the best contact
  const best = pickBestContact(allContacts);
  if (!best) return;

  // 5. Email discovery if we have a name but no email
  let verifiedEmail = best.email ?? lead.email ?? null;
  let emailVerified = lead.email_verified ?? false;

  if (!verifiedEmail && domain && best.name) {
    const knownPattern = await getOrLearnPattern(db, domain);

    if (knownPattern >= 0) {
      // We know the pattern — generate and verify
      const generatedEmail = generateEmail(best.name, domain, knownPattern);
      const verifyResult = await verifyBatch([generatedEmail]);
      if (verifyResult.get(generatedEmail)) {
        verifiedEmail = generatedEmail;
        emailVerified = true;
        log(`Pattern email verified: ${generatedEmail}`);
      }
    } else {
      // Try all patterns, verify each
      const candidates = generateAllCandidates(best.name, domain);
      const results = await verifyBatch(candidates.slice(0, 5), 3);
      for (const [email, valid] of results) {
        if (valid) {
          verifiedEmail = email;
          emailVerified = true;
          // Learn this pattern
          const pi = detectPatternIndex(email, best.name);
          if (pi >= 0) await savePattern(db, domain, pi, email);
          log(`Discovered email pattern: ${email} (pattern ${pi})`);
          break;
        }
      }
    }
  } else if (verifiedEmail && !emailVerified) {
    // Verify the existing email
    const res = await verifyBatch([verifiedEmail]);
    emailVerified = res.get(verifiedEmail) ?? false;
  }

  // Calculate final confidence score
  const confidenceScore = calcConfidence(best, sourceNames.length);

  // Build sources list
  const sourcesArray = [
    ...(lead.sources ?? []),
    ...sourceNames,
  ].filter((s, i, arr) => arr.indexOf(s) === i);

  // Update the lead in Supabase
  const updatePayload: Record<string, unknown> = {
    confidence_score: confidenceScore,
    sources: sourcesArray,
    email_verified: emailVerified,
  };

  // Only overwrite if we found better data
  if (best.name && !lead.full_name) updatePayload.full_name = best.name;
  if (best.title && !lead.designation) updatePayload.designation = best.title;
  if (verifiedEmail && !lead.email) updatePayload.email = verifiedEmail;
  if (best.linkedin_url && !lead.linkedin) updatePayload.linkedin = best.linkedin_url;
  if (best.name) updatePayload.owner_name = best.name;
  if (emailVerified) updatePayload.verified = true;

  try {
    await db.from('leads').update(updatePayload).eq('id', lead.id);
    log(`Updated "${companyName}" — owner: ${best.name}, email: ${verifiedEmail ?? 'none'}, confidence: ${confidenceScore}`);
  } catch (err) {
    log(`DB update failed for "${companyName}": ${err}`);
  }
}

// ─── ENRICHMENT CYCLE ─────────────────────────────────────────
export async function runEnrichmentCycle(batchSize = 20): Promise<void> {
  log('=== Enrichment cycle starting ===');
  const db = getDB();

  try {
    // Get leads that need enrichment: no owner_name, or confidence < 40
    const { data: leads, error } = await db
      .from('leads')
      .select('*')
      .or('owner_name.is.null,confidence_score.lt.40')
      .not('company', 'is', null)
      .order('scraped_at', { ascending: false })
      .limit(batchSize);

    if (error) throw error;
    if (!leads || leads.length === 0) {
      log('No leads to enrich.');
      return;
    }

    log(`Enriching ${leads.length} leads...`);

    for (const lead of leads as Lead[]) {
      try {
        await enrichLead(db, lead);
      } catch (err) {
        log(`Error enriching ${lead.company}: ${err}`);
      }
      // Delay between leads to be respectful
      await sleep(randomInt(2000, 5000));
    }

    log(`=== Enrichment cycle complete: ${leads.length} leads processed ===`);
  } catch (err) {
    log(`Fatal enrichment error: ${err}`);
  }
}
