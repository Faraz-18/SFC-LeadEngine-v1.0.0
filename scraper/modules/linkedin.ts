// ============================================================
// SFC LeadEngine — LinkedIn Scraper
// Strategy: Google dorking → LinkedIn profile URLs → Playwright
// Never requires LinkedIn login. Uses IP rotation + stealth.
// ============================================================
import { chromium as chromiumExtra } from 'playwright-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import * as cheerio from 'cheerio';
import { ipRotator } from './ip-rotator';
import type { EnrichedContact } from '../../types/index';
import { sleep, randomInt, extractEmails } from '../../lib/utils';

chromiumExtra.use(StealthPlugin());

const GOOGLE_SEARCH_UA = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/125.0.0.0 Safari/537.36',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
];

const EXEC_TITLES = [
  'CEO', 'Founder', 'Co-Founder', 'CTO', 'COO', 'CFO', 'CMO', 'President',
  'Director', 'Owner', 'Managing Director', 'VP', 'Head of', 'Partner',
  'General Manager', 'Managing Partner',
];

function randomUA(): string {
  return GOOGLE_SEARCH_UA[Math.floor(Math.random() * GOOGLE_SEARCH_UA.length)];
}

// Use Google to find LinkedIn profile URLs (no login, no block)
async function googleDorkLinkedIn(
  companyName: string,
  city: string,
  titleHint?: string
): Promise<string[]> {
  const title = titleHint ?? 'CEO OR Founder OR Owner OR Director';
  const query = `site:linkedin.com/in "${title}" "${companyName}" "${city}"`;
  const encoded = encodeURIComponent(query);
  const url = `https://www.google.com/search?q=${encoded}&num=10&hl=en`;

  const proxy = await ipRotator.getProxy();
  const launchArgs = [
    '--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage',
    '--disable-gpu', '--no-first-run',
  ];
  if (proxy) {
    launchArgs.push(`--proxy-server=${ipRotator.proxyUrl(proxy)}`);
  }

  const browser = await chromiumExtra.launch({ headless: true, args: launchArgs });
  const profileUrls: string[] = [];

  try {
    const ctx = await browser.newContext({
      userAgent: randomUA(),
      locale: 'en-US',
      viewport: { width: 1280, height: 800 },
    });
    const page = await ctx.newPage();
    await page.route('**/*.{png,jpg,gif,svg,ico,woff,woff2,ttf}', (r) => r.abort());

    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 25000 });
    await sleep(randomInt(1500, 3000));

    // Handle Google consent page
    const consentBtn = page.locator('button:has-text("Accept all"), button:has-text("I agree")').first();
    if (await consentBtn.isVisible().catch(() => false)) {
      await consentBtn.click();
      await sleep(1000);
    }

    const html = await page.content();
    const $ = cheerio.load(html);

    $('a[href]').each((_, el) => {
      const href = $(el).attr('href') ?? '';
      const match = href.match(/linkedin\.com\/in\/([a-zA-Z0-9\-_%]+)/);
      if (match) {
        profileUrls.push(`https://www.linkedin.com/in/${match[1]}`);
      }
    });

    if (proxy) ipRotator.markSuccess(proxy);
  } catch {
    if (proxy) ipRotator.markFailed(proxy);
  } finally {
    await browser.close().catch(() => {});
  }

  return [...new Set(profileUrls)].slice(0, 8);
}

// Scrape a public LinkedIn profile page (no login)
async function scrapeLinkedInProfile(profileUrl: string): Promise<EnrichedContact | null> {
  const proxy = await ipRotator.getProxy();
  const launchArgs = [
    '--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage',
    '--disable-gpu', '--no-first-run',
  ];
  if (proxy) {
    launchArgs.push(`--proxy-server=${ipRotator.proxyUrl(proxy)}`);
  }

  const browser = await chromiumExtra.launch({ headless: true, args: launchArgs });

  try {
    const ctx = await browser.newContext({
      userAgent: randomUA(),
      locale: 'en-US',
      viewport: { width: 1280, height: 900 },
      extraHTTPHeaders: {
        'Accept-Language': 'en-US,en;q=0.9',
        Referer: 'https://www.google.com/',
      },
    });
    const page = await ctx.newPage();
    await page.route('**/*.{png,jpg,gif,svg,ico,woff,woff2,ttf,mp4,webm}', (r) => r.abort());

    await page.goto(profileUrl, { waitUntil: 'domcontentloaded', timeout: 25000 });
    await sleep(randomInt(2000, 4000));

    const html = await page.content();
    const $ = cheerio.load(html);

    // LinkedIn public profile structure
    let name = $('h1.text-heading-xlarge, h1[class*="heading"]').first().text().trim();
    let title = $('div.text-body-medium, [class*="headline"]').first().text().trim();
    let location = $('[class*="location"], .text-body-small').first().text().trim();

    // Fallback: Open Graph meta
    if (!name) name = $('meta[property="og:title"]').attr('content')?.split(' | ')[0] ?? '';
    if (!title) title = $('meta[name="description"]').attr('content')?.split(' at ')[0] ?? '';

    // JSON-LD
    $('script[type="application/ld+json"]').each((_, el) => {
      try {
        const data = JSON.parse($(el).html() ?? '');
        if (data?.name && !name) name = data.name;
        if (data?.jobTitle && !title) title = data.jobTitle;
      } catch {}
    });

    const emails = extractEmails(html);

    if (!name || name.length < 3) {
      if (proxy) ipRotator.markFailed(proxy);
      return null;
    }

    if (proxy) ipRotator.markSuccess(proxy);
    return {
      name: name.trim(),
      title: title.trim(),
      email: emails[0],
      linkedin_url: profileUrl,
      source: 'linkedin',
      confidence: 85,
    };
  } catch {
    if (proxy) ipRotator.markFailed(proxy);
    return null;
  } finally {
    await browser.close().catch(() => {});
  }
}

// Main export: find executives for a company from LinkedIn
export async function findLinkedInContacts(
  companyName: string,
  city: string,
  country: string,
  titleHint?: string
): Promise<EnrichedContact[]> {
  const contacts: EnrichedContact[] = [];

  try {
    // First: Google dork for profile URLs
    const profileUrls = await googleDorkLinkedIn(companyName, city, titleHint);
    await sleep(randomInt(2000, 4000)); // Respect rate limits

    // Also try alternative Google searches for different titles
    if (profileUrls.length < 3) {
      for (const title of EXEC_TITLES.slice(0, 3)) {
        if (contacts.length >= 5) break;
        const moreUrls = await googleDorkLinkedIn(companyName, city, title);
        profileUrls.push(...moreUrls);
        await sleep(randomInt(3000, 6000));
      }
    }

    // Scrape each profile (with delay between requests)
    const uniqueUrls = [...new Set(profileUrls)].slice(0, 6);
    for (const url of uniqueUrls) {
      if (contacts.length >= 5) break;
      const contact = await scrapeLinkedInProfile(url);
      if (contact) contacts.push(contact);
      await sleep(randomInt(3000, 7000)); // Slow rate — avoid ban
    }
  } catch {
    // Fail silently
  }

  return contacts;
}

// Search LinkedIn for people by keyword (broader search)
export async function searchLinkedInPeople(
  keyword: string,
  location: string,
  title: string
): Promise<EnrichedContact[]> {
  const query = `site:linkedin.com/in "${title}" "${keyword}" "${location}"`;
  const encoded = encodeURIComponent(query);
  const url = `https://www.google.com/search?q=${encoded}&num=20&hl=en`;

  const proxy = await ipRotator.getProxy();
  const launchArgs = [
    '--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu',
  ];
  if (proxy) launchArgs.push(`--proxy-server=${ipRotator.proxyUrl(proxy)}`);

  const browser = await chromiumExtra.launch({ headless: true, args: launchArgs });
  const contacts: EnrichedContact[] = [];

  try {
    const ctx = await browser.newContext({
      userAgent: randomUA(),
      locale: 'en-US',
      viewport: { width: 1280, height: 800 },
    });
    const page = await ctx.newPage();
    await page.route('**/*.{png,jpg,gif,svg,ico,woff,woff2}', (r) => r.abort());
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
    await sleep(randomInt(1500, 2500));

    const consentBtn = page.locator('button:has-text("Accept all"), button:has-text("I agree")').first();
    if (await consentBtn.isVisible().catch(() => false)) {
      await consentBtn.click();
      await sleep(1000);
    }

    const html = await page.content();
    const $ = cheerio.load(html);

    // Extract name + title snippets from Google result descriptions
    $('div[data-sokoban-container] .VwiC3b, .g .VwiC3b, .g .s').each((_, el) => {
      const snippet = $(el).text();
      const nameMatch = snippet.match(/^([A-Z][a-z]+ [A-Z][a-z]+(?:\s[A-Z][a-z]+)?)\s*[-–|]\s*([^|.]{5,60})/);
      if (nameMatch) {
        contacts.push({
          name: nameMatch[1],
          title: nameMatch[2].trim(),
          source: 'linkedin_search',
          confidence: 55,
        });
      }
    });

    if (proxy) ipRotator.markSuccess(proxy);
  } catch {
    if (proxy) ipRotator.markFailed(proxy);
  } finally {
    await browser.close().catch(() => {});
  }

  return contacts.slice(0, 10);
}
