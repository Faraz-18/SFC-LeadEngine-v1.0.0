// ============================================================
// SFC LeadEngine — News & Press Release Crawler
// Google News, PR Newswire, BusinessWire, Globe Newswire
// Finds executive names mentioned in company news
// ============================================================
import axios from 'axios';
import * as cheerio from 'cheerio';
import { sleep, randomInt, extractEmails } from '../../lib/utils';
import type { EnrichedContact } from '../../types/index';

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
};

const TITLE_PATTERNS = [
  /\b(CEO|Chief Executive Officer|Founder|Co-Founder|CTO|CMO|COO|CFO|President|Director|Owner|Chairman|Managing Director|VP|Vice President|Partner|Head of \w+)\b/gi,
];

const APPOINTS_PATTERNS = [
  /(?:appoints?|names?|announces?|promotes?|hires?|welcomes?)\s+([A-Z][a-z]+ [A-Z][a-z]+(?:\s[A-Z][a-z]+)?)\s+(?:as|to)\s+([^.!?]{5,80})/gi,
  /([A-Z][a-z]+ [A-Z][a-z]+(?:\s[A-Z][a-z]+)?),\s+(CEO|CTO|COO|CFO|CMO|President|Founder|Director|Owner|VP|Chairman)[,\s]/gi,
  /"([A-Z][a-z]+ [A-Z][a-z]+(?:\s[A-Z][a-z]+)?)"\s*,\s*(CEO|CTO|COO|CFO|CMO|President|Founder|Director|Owner|VP)/gi,
];

function extractContactsFromText(text: string, source: string): EnrichedContact[] {
  const contacts: EnrichedContact[] = [];
  const seen = new Set<string>();

  for (const pattern of APPOINTS_PATTERNS) {
    pattern.lastIndex = 0;
    let match;
    while ((match = pattern.exec(text)) !== null) {
      const name = match[1]?.trim();
      const title = match[2]?.trim();
      if (name && title && name.split(' ').length >= 2) {
        const key = `${name}|${title}`.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          contacts.push({ name, title, source, confidence: 72 });
        }
      }
    }
  }

  return contacts;
}

// ─── GOOGLE NEWS ─────────────────────────────────────────────
export async function scrapeGoogleNews(
  companyName: string,
  industry?: string
): Promise<EnrichedContact[]> {
  const contacts: EnrichedContact[] = [];

  try {
    const query = industry
      ? `"${companyName}" ${industry} CEO OR Founder OR Director`
      : `"${companyName}" CEO OR Founder OR Director OR appoints OR names OR hires`;
    const encoded = encodeURIComponent(query);
    const url = `https://news.google.com/rss/search?q=${encoded}&hl=en-US&gl=US&ceid=US:en`;

    const { data: xml } = await axios.get<string>(url, { headers: HEADERS, timeout: 15000 });
    const $ = cheerio.load(xml, { xmlMode: true });

    $('item').each((_, el) => {
      const title = $(el).find('title').text();
      const description = $(el).find('description').text().replace(/<[^>]*>/g, '');
      const text = `${title} ${description}`;
      contacts.push(...extractContactsFromText(text, 'google_news'));
    });
  } catch {
    // Skip
  }

  return contacts.slice(0, 10);
}

// ─── PR NEWSWIRE ─────────────────────────────────────────────
export async function scrapePRNewswire(
  companyName: string,
  industry?: string
): Promise<EnrichedContact[]> {
  const contacts: EnrichedContact[] = [];

  try {
    const query = encodeURIComponent(companyName);
    const url = `https://www.prnewswire.com/rss/news-releases-list.rss?p=1&co=${query}`;

    const { data: xml } = await axios.get<string>(url, { headers: HEADERS, timeout: 12000 });
    const $ = cheerio.load(xml, { xmlMode: true });

    const articleUrls: string[] = [];
    $('item').each((_, el) => {
      const link = $(el).find('link').text().trim() || $(el).find('guid').text().trim();
      if (link && link.startsWith('http')) articleUrls.push(link);
    });

    // Fetch first few articles for executive mentions
    for (const articleUrl of articleUrls.slice(0, 5)) {
      try {
        const { data: html } = await axios.get<string>(articleUrl, { headers: HEADERS, timeout: 10000 });
        const $a = cheerio.load(html);
        const text = $a('article, .release-body, .main-content').text();
        contacts.push(...extractContactsFromText(text, 'pr_newswire'));
      } catch {}
      await sleep(randomInt(500, 1000));
    }
  } catch {
    // Skip
  }

  return contacts.slice(0, 8);
}

// ─── BUSINESSWIRE ────────────────────────────────────────────
export async function scrapeBusinessWire(
  companyName: string
): Promise<EnrichedContact[]> {
  const contacts: EnrichedContact[] = [];

  try {
    const query = encodeURIComponent(`${companyName} CEO OR Director OR Founder`);
    const url = `https://www.businesswire.com/rss/home/?rss=G22&search=${query}`;

    const { data: xml } = await axios.get<string>(url, { headers: HEADERS, timeout: 12000 });
    const $ = cheerio.load(xml, { xmlMode: true });

    $('item').each((_, el) => {
      const title = $(el).find('title').text();
      const desc = $(el).find('description').text().replace(/<[^>]*>/g, '');
      const text = `${title} ${desc}`;
      contacts.push(...extractContactsFromText(text, 'businesswire'));
    });
  } catch {
    // Skip
  }

  return contacts.slice(0, 8);
}

// ─── GLOBE NEWSWIRE ──────────────────────────────────────────
export async function scrapeGlobeNewswire(
  companyName: string
): Promise<EnrichedContact[]> {
  const contacts: EnrichedContact[] = [];

  try {
    const query = encodeURIComponent(companyName);
    const url = `https://www.globenewswire.com/RssFeed/organization/${query}`;

    const { data: xml } = await axios.get<string>(url, { headers: HEADERS, timeout: 12000 });
    const $ = cheerio.load(xml, { xmlMode: true });

    $('item').each((_, el) => {
      const title = $(el).find('title').text();
      const desc = $(el).find('description').text().replace(/<[^>]*>/g, '');
      contacts.push(...extractContactsFromText(`${title} ${desc}`, 'globe_newswire'));
    });
  } catch {
    // Skip
  }

  return contacts.slice(0, 8);
}

// ─── CONFERENCE SPEAKER PAGES ────────────────────────────────
export async function scrapeConferenceSpeakers(
  industry: string,
  city: string
): Promise<EnrichedContact[]> {
  const contacts: EnrichedContact[] = [];

  try {
    // Google for conference speaker lists
    const query = `"${industry}" conference speakers "${city}" CEO OR Founder OR Director site:*.com`;
    const encoded = encodeURIComponent(query);
    const url = `https://www.google.com/search?q=${encoded}&num=10`;

    const { data: html } = await axios.get<string>(url, { headers: HEADERS, timeout: 15000 });
    const $ = cheerio.load(html);

    // Extract speaker pages from search results
    const speakerUrls: string[] = [];
    $('a[href]').each((_, el) => {
      const href = $(el).attr('href') ?? '';
      if (href.includes('/speakers') || href.includes('/speaker') || href.includes('/panelists')) {
        const match = href.match(/url=([^&]+)/);
        if (match) speakerUrls.push(decodeURIComponent(match[1]));
      }
    });

    for (const spUrl of speakerUrls.slice(0, 3)) {
      try {
        const { data: spHtml } = await axios.get<string>(spUrl, { headers: HEADERS, timeout: 10000 });
        const $s = cheerio.load(spHtml);

        $s('.speaker, .speaker-card, [class*="speaker"]').each((_, el) => {
          const name = $s(el).find('h2, h3, h4, .name, strong').first().text().trim();
          const title = $s(el).find('.title, .role, p').first().text().trim();
          if (name && name.split(' ').length >= 2) {
            contacts.push({ name, title, source: 'conference_speakers', confidence: 65 });
          }
        });
      } catch {}
      await sleep(randomInt(500, 1000));
    }
  } catch {
    // Skip
  }

  return contacts.slice(0, 15);
}

// ─── AGGREGATE ALL NEWS SOURCES ──────────────────────────────
export async function scrapeAllNewsSources(
  companyName: string,
  industry?: string
): Promise<EnrichedContact[]> {
  const results = await Promise.allSettled([
    scrapeGoogleNews(companyName, industry),
    scrapePRNewswire(companyName),
    scrapeBusinessWire(companyName),
    scrapeGlobeNewswire(companyName),
  ]);

  const all: EnrichedContact[] = [];
  for (const r of results) {
    if (r.status === 'fulfilled') all.push(...r.value);
  }

  // Deduplicate by name
  const seen = new Set<string>();
  return all.filter((c) => {
    const key = c.name.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 15);
}
