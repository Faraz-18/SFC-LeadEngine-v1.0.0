// ============================================================
// SFC LeadEngine — Playwright Stealth Scraper Engine
// ============================================================
import { Browser, BrowserContext, Page } from 'playwright';
import { chromium as chromiumExtra } from 'playwright-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import * as cheerio from 'cheerio';
import { createClient } from '@supabase/supabase-js';
import { extractEmails, extractPhones, normalizeUrl, sleep, randomInt } from '../lib/utils';
import type { ScrapedLead } from '../types/index';

chromiumExtra.use(StealthPlugin());

// ─── USER AGENTS ─────────────────────────────────────────────
const USER_AGENTS: string[] = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:127.0) Gecko/20100101 Firefox/127.0',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 11.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
  'Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 Edg/126.0.0.0',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
  'Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:127.0) Gecko/20100101 Firefox/127.0',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:127.0) Gecko/20100101 Firefox/127.0',
  'Mozilla/5.0 (X11; Linux x86_64; rv:127.0) Gecko/20100101 Firefox/127.0',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_14_6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; WOW64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Linux; Android 13; Samsung Galaxy S23) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 OPR/112.0.0.0',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 OPR/112.0.0.0',
  'Mozilla/5.0 (X11; CrOS x86_64 15633.69.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 13_6) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:126.0) Gecko/20100101 Firefox/126.0',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 12_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Safari/605.1.15',
  'Mozilla/5.0 (Linux; Android 12; Pixel 6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
  'Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/118.0.0.0 Safari/537.36',
  'Mozilla/5.0 (X11; Fedora; Linux x86_64; rv:127.0) Gecko/20100101 Firefox/127.0',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/117.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:125.0) Gecko/20100101 Firefox/125.0',
  'Mozilla/5.0 (Linux; Android 11; OnePlus 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 11_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/116.0.0.0 Safari/537.36',
  'Mozilla/5.0 (X11; Linux x86_64; rv:126.0) Gecko/20100101 Firefox/126.0',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  'Mozilla/5.0 (iPad; CPU OS 16_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.5 Mobile/15E148 Safari/604.1',
  'Mozilla/5.0 (Linux; Android 10; Huawei P30) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
  'Mozilla/5.0 (Windows NT 6.1; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
];

function randomUA(): string {
  return USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
}

// ─── SUPABASE ────────────────────────────────────────────────
function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL ?? '';
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
  if (!url || !key) throw new Error('Missing Supabase credentials in environment.');
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

// ─── ENGINE CLASS ────────────────────────────────────────────
export class ScraperEngine {
  private browser: Browser | null = null;
  private supabase = getSupabaseAdmin();
  private delayMin: number;
  private delayMax: number;
  private retryAttempts: number;
  private batchSize: number;

  constructor(options?: {
    delayMin?: number;
    delayMax?: number;
    retryAttempts?: number;
    batchSize?: number;
  }) {
    this.delayMin = options?.delayMin ?? Number(process.env.SCRAPER_DELAY_MIN ?? 2000);
    this.delayMax = options?.delayMax ?? Number(process.env.SCRAPER_DELAY_MAX ?? 5000);
    this.retryAttempts = options?.retryAttempts ?? Number(process.env.SCRAPER_RETRY_ATTEMPTS ?? 3);
    this.batchSize = options?.batchSize ?? Number(process.env.SCRAPER_BATCH_SIZE ?? 100);
  }

  async initialize(): Promise<void> {
    this.browser = await chromiumExtra.launch({
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-blink-features=AutomationControlled',
        '--disable-infobars',
        '--disable-dev-shm-usage',  // Use /tmp instead of /dev/shm (saves ~100MB on 1GB servers)
        '--no-first-run',
        '--disable-gpu',
        '--no-zygote',              // Skip zygote process, saves ~50MB
        '--single-process',         // Single process mode, saves ~150MB (less stable but OK for headless)
        '--disable-extensions',
        '--disable-background-networking',
        '--disable-default-apps',
        '--disable-sync',
        '--disable-translate',
        '--hide-scrollbars',
        '--metrics-recording-only',
        '--mute-audio',
        '--no-default-browser-check',
        '--window-size=1280,720',
      ],
    });
  }

  async close(): Promise<void> {
    await this.browser?.close();
    this.browser = null;
  }

  private async newPage(): Promise<Page> {
    if (!this.browser) throw new Error('Browser not initialized. Call initialize() first.');
    const context: BrowserContext = await this.browser.newContext({
      userAgent: randomUA(),
      viewport: { width: 1366, height: 768 },
      locale: 'en-US',
      timezoneId: 'America/New_York',
      extraHTTPHeaders: {
        'Accept-Language': 'en-US,en;q=0.9',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
        'Accept-Encoding': 'gzip, deflate, br',
      },
    });
    const page = await context.newPage();
    // Block heavy resources for speed
    await page.route('**/*.{png,jpg,jpeg,gif,svg,ico,woff,woff2,ttf,otf}', (route) => route.abort());
    return page;
  }

  private async retry<T>(fn: () => Promise<T>): Promise<T | null> {
    for (let i = 0; i < this.retryAttempts; i++) {
      try {
        return await fn();
      } catch (err) {
        if (i < this.retryAttempts - 1) {
          await sleep(randomInt(this.delayMin, this.delayMax));
        }
      }
    }
    return null;
  }

  private async randomDelay(): Promise<void> {
    await sleep(randomInt(this.delayMin, this.delayMax));
  }

  // ─── MAIN SCRAPE ORCHESTRATOR ─────────────────────────────
  async scrape(country: string, city: string, industry: string): Promise<{
    found: number;
    inserted: number;
  }> {
    const allLeads: ScrapedLead[] = [];

    const scrapers: Array<() => Promise<ScrapedLead[]>> = [
      () => this.scrapeGoogleMaps(country, city, industry),
      () => this.scrapeYelp(country, city, industry),
      () => this.scrapeHotfrog(country, city, industry),
      () => this.scrapeCylex(country, city, industry),
      () => this.scrapeTrustpilot(country, city, industry),
      () => this.scrapeClutch(country, city, industry),
      () => this.scrapeCrunchbase(country, city, industry),
      () => this.scrapeYellowPages(country, city, industry),
    ];

    // Country-specific government registries
    if (country === 'United Kingdom') scrapers.push(() => this.scrapeCompaniesHouse(city, industry));
    if (country === 'United States') scrapers.push(() => this.scrapeSECEdgar(city, industry));
    if (country === 'Australia') scrapers.push(() => this.scrapeASIC(city, industry));

    for (const scraper of scrapers) {
      const result = await this.retry(scraper).catch(() => null);
      if (result) {
        allLeads.push(
          ...result.map((l) => ({ ...l, country, city, industry }))
        );
      }
      await this.randomDelay();
    }

    // Deduplicate by email
    const seen = new Set<string>();
    const unique = allLeads.filter((l) => {
      if (!l.email) return true;
      if (seen.has(l.email.toLowerCase())) return false;
      seen.add(l.email.toLowerCase());
      return true;
    });

    // Batch insert
    let inserted = 0;
    for (let i = 0; i < unique.length; i += this.batchSize) {
      const batch = unique.slice(i, i + this.batchSize);
      const { error, count } = await this.supabase
        .from('leads')
        .upsert(
          batch.map((l) => ({
            full_name: l.full_name ?? null,
            designation: l.designation ?? null,
            company: l.company ?? null,
            industry: l.industry ?? null,
            email: l.email ?? null,
            phone: l.phone ?? null,
            whatsapp: l.whatsapp ?? null,
            country: l.country ?? null,
            city: l.city ?? null,
            website: l.website ? normalizeUrl(l.website) : null,
            linkedin: l.linkedin ?? null,
            twitter: l.twitter ?? null,
            facebook: l.facebook ?? null,
            instagram: l.instagram ?? null,
            youtube: l.youtube ?? null,
            company_size: l.company_size ?? null,
            revenue_estimate: l.revenue_estimate ?? null,
            founded_year: l.founded_year ?? null,
            address: l.address ?? null,
            source: l.source ?? null,
            raw_data: l.raw_data ?? null,
            scraped_at: new Date().toISOString(),
          })),
          { onConflict: 'email', ignoreDuplicates: true }
        );

      if (!error) inserted += count ?? batch.length;
    }

    this.log(country, city, industry, unique.length, inserted);
    return { found: unique.length, inserted };
  }

  private log(country: string, city: string, industry: string, found: number, inserted: number): void {
    const ts = new Date().toISOString();
    process.stdout.write(`[${ts}] ${country}/${city}/${industry} — found: ${found}, inserted: ${inserted}\n`);
  }

  // ─── SCRAPER: GOOGLE MAPS ────────────────────────────────
  async scrapeGoogleMaps(country: string, city: string, industry: string): Promise<ScrapedLead[]> {
    const page = await this.newPage();
    const leads: ScrapedLead[] = [];
    try {
      const query = encodeURIComponent(`${industry} ${city} ${country}`);
      await page.goto(`https://www.google.com/maps/search/${query}`, { waitUntil: 'networkidle', timeout: 30000 });
      await sleep(2000);

      // Scroll to load more results
      for (let i = 0; i < 5; i++) {
        await page.evaluate(() => {
          const panel = document.querySelector('[role="main"]');
          if (panel) panel.scrollTop += 800;
        });
        await sleep(1000);
      }

      const html = await page.content();
      const $ = cheerio.load(html);

      $('[data-result-index]').each((_, el) => {
        const name = $(el).find('.fontHeadlineSmall, h3').first().text().trim();
        const address = $(el).find('[data-tooltip="Copy address"]').text().trim() ||
          $(el).find('.fontBodyMedium').first().text().trim();
        const phone = $(el).find('[data-tooltip="Copy phone number"]').text().trim();
        const website = $(el).find('a[data-value="Website"]').attr('href') ?? '';
        const text = $(el).text();
        const emails = extractEmails(text);

        if (name) {
          leads.push({
            company: name,
            address,
            phone: phone || (extractPhones(text)[0] ?? undefined),
            website: website || undefined,
            email: emails[0] ?? undefined,
            source: 'google_maps',
          });
        }
      });
    } catch {
      // Skip silently
    } finally {
      await page.context().close();
    }
    return leads;
  }

  // ─── SCRAPER: YELP ──────────────────────────────────────
  async scrapeYelp(country: string, city: string, industry: string): Promise<ScrapedLead[]> {
    const page = await this.newPage();
    const leads: ScrapedLead[] = [];
    try {
      const query = encodeURIComponent(industry);
      const loc = encodeURIComponent(`${city}, ${country}`);
      await page.goto(`https://www.yelp.com/search?find_desc=${query}&find_loc=${loc}`, {
        waitUntil: 'networkidle',
        timeout: 30000,
      });
      await sleep(2000);

      const html = await page.content();
      const $ = cheerio.load(html);

      $('[data-testid="serp-ia-card"]').each((_, el) => {
        const name = $(el).find('a.businessName__09f24__EYSZE, h3 a').first().text().trim();
        const phone = $(el).find('[data-font-weight="semibold"]').filter((_, e) => /\d{3}/.test($(e).text())).first().text().trim();
        const address = $(el).find('address, p[class*="secondaryAttributes"]').first().text().trim();
        const website = $(el).find('a[href*="biz_redir"]').attr('href') ?? '';
        const text = $(el).text();
        const emails = extractEmails(text);

        if (name) {
          leads.push({
            company: name,
            address,
            phone: phone || (extractPhones(text)[0] ?? undefined),
            website: website || undefined,
            email: emails[0] ?? undefined,
            source: 'yelp',
          });
        }
      });
    } catch {
      // Skip silently
    } finally {
      await page.context().close();
    }
    return leads;
  }

  // ─── SCRAPER: YELLOW PAGES ──────────────────────────────
  async scrapeYellowPages(country: string, city: string, industry: string): Promise<ScrapedLead[]> {
    const page = await this.newPage();
    const leads: ScrapedLead[] = [];
    try {
      const query = encodeURIComponent(industry);
      const loc = encodeURIComponent(`${city}, ${country}`);
      await page.goto(`https://www.yellowpages.com/search?search_terms=${query}&geo_location_terms=${loc}`, {
        waitUntil: 'networkidle',
        timeout: 30000,
      });
      await sleep(2000);

      const html = await page.content();
      const $ = cheerio.load(html);

      $('.result').each((_, el) => {
        const name = $(el).find('.business-name span').first().text().trim();
        const phone = $(el).find('.phones.phone.primary').text().trim();
        const address = $(el).find('.adr').text().replace(/\s+/g, ' ').trim();
        const website = $(el).find('a.track-visit-website').attr('href') ?? '';
        const email = extractEmails($(el).text())[0];

        if (name) {
          leads.push({
            company: name,
            phone: phone || undefined,
            address: address || undefined,
            website: website || undefined,
            email: email || undefined,
            source: 'yellow_pages',
          });
        }
      });
    } catch {
      // Skip silently
    } finally {
      await page.context().close();
    }
    return leads;
  }

  // ─── SCRAPER: HOTFROG ───────────────────────────────────
  async scrapeHotfrog(country: string, city: string, industry: string): Promise<ScrapedLead[]> {
    const page = await this.newPage();
    const leads: ScrapedLead[] = [];
    try {
      const tld = this.getCountryTLD(country);
      const query = encodeURIComponent(industry);
      const loc = encodeURIComponent(city);
      await page.goto(`https://www.hotfrog.${tld}/search/${loc}/${query}`, {
        waitUntil: 'networkidle',
        timeout: 30000,
      });
      await sleep(2000);

      const html = await page.content();
      const $ = cheerio.load(html);

      $('.search-result-item, .listing').each((_, el) => {
        const name = $(el).find('.company-name, h3 a, h2 a').first().text().trim();
        const phone = $(el).find('.phone, [itemprop="telephone"]').first().text().trim();
        const address = $(el).find('[itemprop="address"], .address').text().replace(/\s+/g, ' ').trim();
        const website = $(el).find('a.website, a[href*="http"]').not('[href*="hotfrog"]').first().attr('href') ?? '';
        const email = extractEmails($(el).text())[0];

        if (name) {
          leads.push({
            company: name,
            phone: phone || undefined,
            address: address || undefined,
            website: website || undefined,
            email: email || undefined,
            source: 'hotfrog',
          });
        }
      });
    } catch {
      // Skip silently
    } finally {
      await page.context().close();
    }
    return leads;
  }

  // ─── SCRAPER: CYLEX ─────────────────────────────────────
  async scrapeCylex(country: string, city: string, industry: string): Promise<ScrapedLead[]> {
    const page = await this.newPage();
    const leads: ScrapedLead[] = [];
    try {
      const tld = this.getCountryTLD(country);
      const query = encodeURIComponent(industry);
      const loc = encodeURIComponent(city);
      await page.goto(`https://www.cylex.${tld}/s/${query}-${loc}.html`, {
        waitUntil: 'networkidle',
        timeout: 30000,
      });
      await sleep(2000);

      const html = await page.content();
      const $ = cheerio.load(html);

      $('.result-wrapper, article.result').each((_, el) => {
        const name = $(el).find('.result-title a, h2 a, h3 a').first().text().trim();
        const phone = $(el).find('[itemprop="telephone"], .phone-number').first().text().trim();
        const address = $(el).find('[itemprop="address"], .address').text().replace(/\s+/g, ' ').trim();
        const website = $(el).find('a.website-link, [itemprop="url"]').attr('href') ?? '';
        const email = extractEmails($(el).text())[0];

        if (name) {
          leads.push({
            company: name,
            phone: phone || undefined,
            address: address || undefined,
            website: website || undefined,
            email: email || undefined,
            source: 'cylex',
          });
        }
      });
    } catch {
      // Skip silently
    } finally {
      await page.context().close();
    }
    return leads;
  }

  // ─── SCRAPER: TRUSTPILOT ────────────────────────────────
  async scrapeTrustpilot(country: string, city: string, industry: string): Promise<ScrapedLead[]> {
    const page = await this.newPage();
    const leads: ScrapedLead[] = [];
    try {
      const cat = encodeURIComponent(industry.toLowerCase().replace(/\s+/g, '_'));
      await page.goto(`https://www.trustpilot.com/categories/${cat}?location=${encodeURIComponent(country)}`, {
        waitUntil: 'networkidle',
        timeout: 30000,
      });
      await sleep(2000);

      const html = await page.content();
      const $ = cheerio.load(html);

      $('[data-business-unit-id], .paper_paper__1PY90').each((_, el) => {
        const name = $(el).find('p[data-business-unit-name], .businessUnitDisplayName').first().text().trim();
        const website = $(el).find('a[href*="trustpilot.com/review"]').attr('href') ?? '';
        const rating = $(el).find('[data-rating-typography]').text().trim();
        const text = $(el).text();
        const emails = extractEmails(text);
        const phones = extractPhones(text);

        if (name) {
          leads.push({
            company: name,
            website: website ? `https://www.trustpilot.com${website}` : undefined,
            email: emails[0] ?? undefined,
            phone: phones[0] ?? undefined,
            source: 'trustpilot',
            raw_data: { rating },
          });
        }
      });
    } catch {
      // Skip silently
    } finally {
      await page.context().close();
    }
    return leads;
  }

  // ─── SCRAPER: CLUTCH.CO ─────────────────────────────────
  async scrapeClutch(country: string, city: string, industry: string): Promise<ScrapedLead[]> {
    const page = await this.newPage();
    const leads: ScrapedLead[] = [];
    try {
      const service = encodeURIComponent(industry.toLowerCase().replace(/\s+/g, '-'));
      const loc = encodeURIComponent(city.toLowerCase().replace(/\s+/g, '-'));
      await page.goto(`https://clutch.co/agencies/${service}/${loc}`, {
        waitUntil: 'networkidle',
        timeout: 30000,
      });
      await sleep(2000);

      const html = await page.content();
      const $ = cheerio.load(html);

      $('li[data-uid], .provider-row').each((_, el) => {
        const name = $(el).find('.company_info h3, .company-name').first().text().trim();
        const website = $(el).find('a[title*="Visit"], .website-link').attr('href') ?? '';
        const location = $(el).find('.location').text().trim();
        const employees = $(el).find('.employees').text().trim();
        const founded = $(el).find('.founded').text().trim();
        const description = $(el).find('.tagline, .summary').text().trim();
        const text = $(el).text();
        const emails = extractEmails(text);

        if (name) {
          leads.push({
            company: name,
            website: website || undefined,
            address: location || undefined,
            company_size: employees || undefined,
            founded_year: founded?.replace(/\D/g, '') || undefined,
            email: emails[0] ?? undefined,
            source: 'clutch',
            raw_data: { description },
          });
        }
      });
    } catch {
      // Skip silently
    } finally {
      await page.context().close();
    }
    return leads;
  }

  // ─── SCRAPER: CRUNCHBASE ────────────────────────────────
  async scrapeCrunchbase(country: string, city: string, industry: string): Promise<ScrapedLead[]> {
    const page = await this.newPage();
    const leads: ScrapedLead[] = [];
    try {
      const query = encodeURIComponent(`${industry} ${city}`);
      await page.goto(`https://www.crunchbase.com/textsearch?q=${query}`, {
        waitUntil: 'networkidle',
        timeout: 30000,
      });
      await sleep(3000);

      const html = await page.content();
      const $ = cheerio.load(html);

      $('cb-text-search-result-item, .results-page-content .cb-card').each((_, el) => {
        const name = $(el).find('.identifier-label, h3 a').first().text().trim();
        const description = $(el).find('.description, p').first().text().trim();
        const location = $(el).find('[field="location"]').text().trim();
        const employees = $(el).find('[field="num_employees_enum"]').text().trim();
        const founded = $(el).find('[field="founded_on"]').text().trim();
        const website = $(el).find('[field="website"] a').attr('href') ?? '';
        const text = $(el).text();
        const emails = extractEmails(text);

        if (name) {
          leads.push({
            company: name,
            address: location || undefined,
            company_size: employees || undefined,
            founded_year: founded ? founded.split('-')[0] : undefined,
            website: website || undefined,
            email: emails[0] ?? undefined,
            source: 'crunchbase',
            raw_data: { description },
          });
        }
      });
    } catch {
      // Skip silently
    } finally {
      await page.context().close();
    }
    return leads;
  }

  // ─── SCRAPER: UK COMPANIES HOUSE (FREE API) ─────────────
  async scrapeCompaniesHouse(city: string, industry: string): Promise<ScrapedLead[]> {
    const leads: ScrapedLead[] = [];
    try {
      const apiKey = process.env.COMPANIES_HOUSE_API_KEY ?? '';
      const query = encodeURIComponent(industry);
      const url = `https://api.company-information.service.gov.uk/search/companies?q=${query}&items_per_page=20`;
      const headers: Record<string, string> = apiKey
        ? { Authorization: `Basic ${Buffer.from(`${apiKey}:`).toString('base64')}` }
        : {};

      const response = await fetch(url, { headers });
      if (!response.ok) return leads;

      const data = (await response.json()) as {
        items?: Array<{
          title?: string;
          company_number?: string;
          company_status?: string;
          date_of_creation?: string;
          address?: { address_line_1?: string; locality?: string; postal_code?: string };
          company_type?: string;
        }>;
      };

      for (const item of data.items ?? []) {
        leads.push({
          company: item.title ?? undefined,
          address: [item.address?.address_line_1, item.address?.locality, item.address?.postal_code]
            .filter(Boolean).join(', '),
          founded_year: item.date_of_creation?.split('-')[0] ?? undefined,
          source: 'companies_house',
          raw_data: {
            company_number: item.company_number,
            company_status: item.company_status,
            company_type: item.company_type,
          },
        });
      }
    } catch {
      // Skip silently
    }
    return leads;
  }

  // ─── SCRAPER: SEC EDGAR (FREE) ──────────────────────────
  async scrapeSECEdgar(city: string, industry: string): Promise<ScrapedLead[]> {
    const leads: ScrapedLead[] = [];
    try {
      const query = encodeURIComponent(industry);
      const url = `https://efts.sec.gov/LATEST/search-index?q=${query}&dateRange=custom&startdt=2000-01-01&enddt=2024-12-31&forms=10-K`;
      const response = await fetch(url, {
        headers: { 'User-Agent': 'SFCLeadEngine contact@sfc.com', Accept: 'application/json' },
      });
      if (!response.ok) return leads;

      const data = (await response.json()) as {
        hits?: { hits?: Array<{ _source?: { entity_name?: string; file_date?: string; period_of_report?: string } }> };
      };

      for (const hit of data.hits?.hits ?? []) {
        const src = hit._source;
        leads.push({
          company: src?.entity_name ?? undefined,
          founded_year: src?.file_date?.split('-')[0] ?? undefined,
          source: 'sec_edgar',
          raw_data: { period: src?.period_of_report },
        });
      }
    } catch {
      // Skip silently
    }
    return leads;
  }

  // ─── SCRAPER: OPENCORPORATES (FREE TIER) ────────────────
  async scrapeOpenCorporates(country: string, city: string, industry: string): Promise<ScrapedLead[]> {
    const leads: ScrapedLead[] = [];
    try {
      const query = encodeURIComponent(industry);
      const countryCode = this.getCountryCode(country);
      const url = `https://api.opencorporates.com/v0.4/companies/search?q=${query}&jurisdiction_code=${countryCode}&per_page=20`;
      const response = await fetch(url);
      if (!response.ok) return leads;

      const data = (await response.json()) as {
        results?: {
          companies?: Array<{
            company?: {
              name?: string;
              company_number?: string;
              incorporation_date?: string;
              registered_address?: { street_address?: string; locality?: string; country?: string };
              current_status?: string;
            };
          }>;
        };
      };

      for (const item of data.results?.companies ?? []) {
        const c = item.company;
        leads.push({
          company: c?.name ?? undefined,
          address: [c?.registered_address?.street_address, c?.registered_address?.locality]
            .filter(Boolean).join(', '),
          founded_year: c?.incorporation_date?.split('-')[0] ?? undefined,
          source: 'opencorporates',
          raw_data: { company_number: c?.company_number, status: c?.current_status },
        });
      }
    } catch {
      // Skip silently
    }
    return leads;
  }

  // ─── SCRAPER: ASIC (AUSTRALIA) ──────────────────────────
  async scrapeASIC(city: string, industry: string): Promise<ScrapedLead[]> {
    const page = await this.newPage();
    const leads: ScrapedLead[] = [];
    try {
      const query = encodeURIComponent(industry);
      await page.goto(`https://connectonline.asic.gov.au/RegistrySearch/faces/landing/panelSearch.jspx?searchText=${query}&searchType=OrgAndBus`, {
        waitUntil: 'networkidle',
        timeout: 30000,
      });
      await sleep(3000);

      const html = await page.content();
      const $ = cheerio.load(html);

      $('tr.resultsRow, .searchResultRow').each((_, el) => {
        const name = $(el).find('.entityName, td:first-child').text().trim();
        const type = $(el).find('.entityType, td:nth-child(2)').text().trim();
        const status = $(el).find('.entityStatus, td:nth-child(3)').text().trim();
        const number = $(el).find('.entityNumber, td:nth-child(4)').text().trim();

        if (name) {
          leads.push({
            company: name,
            source: 'asic',
            raw_data: { type, status, number },
          });
        }
      });
    } catch {
      // Skip silently
    } finally {
      await page.context().close();
    }
    return leads;
  }

  // ─── HELPERS ─────────────────────────────────────────────
  private getCountryTLD(country: string): string {
    const map: Record<string, string> = {
      'United States': 'com',
      'United Kingdom': 'co.uk',
      'Australia': 'com.au',
      'Canada': 'ca',
      'Germany': 'de',
      'France': 'fr',
      'India': 'in',
      'New Zealand': 'co.nz',
      'Netherlands': 'nl',
      'Spain': 'es',
      'Italy': 'it',
      'Brazil': 'com.br',
      'South Africa': 'co.za',
      'Mexico': 'com.mx',
    };
    return map[country] ?? 'com';
  }

  private getCountryCode(country: string): string {
    const map: Record<string, string> = {
      'United States': 'us',
      'United Kingdom': 'gb',
      'Australia': 'au',
      'Canada': 'ca',
      'Germany': 'de',
      'France': 'fr',
      'India': 'in',
      'Netherlands': 'nl',
      'Spain': 'es',
      'Italy': 'it',
      'Brazil': 'br',
      'South Africa': 'za',
      'Mexico': 'mx',
      'Japan': 'jp',
      'China': 'cn',
      'Singapore': 'sg',
      'UAE': 'ae',
      'New Zealand': 'nz',
    };
    return map[country] ?? 'us';
  }
}
