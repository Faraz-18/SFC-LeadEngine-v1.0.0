// ============================================================
// SFC LeadEngine — Company Website Crawler
// Visits About/Team/Leadership pages, extracts people + emails
// ============================================================
import * as cheerio from 'cheerio';
import axios from 'axios';
import type { EnrichedContact } from '../../types/index';
import { extractEmails, extractPhones, normalizeUrl, sleep, randomInt } from '../../lib/utils';

const TEAM_PAGE_PATTERNS = [
  '/about', '/about-us', '/about-us/', '/about/',
  '/team', '/team/', '/our-team', '/our-team/',
  '/leadership', '/leadership/', '/management', '/management/',
  '/people', '/people/', '/staff', '/staff/',
  '/founders', '/founders/', '/executives', '/executives/',
  '/who-we-are', '/who-we-are/', '/company', '/company/',
  '/meet-the-team', '/contact', '/contact-us',
];

const TITLE_KEYWORDS = [
  'ceo', 'chief executive', 'founder', 'co-founder', 'cofounder',
  'cto', 'coo', 'cfo', 'cmo', 'cpo', 'president', 'vice president', 'vp',
  'director', 'head of', 'manager', 'owner', 'partner', 'principal',
  'doctor', 'dr.', 'dentist', 'attorney', 'lawyer', 'consultant',
  'managing partner', 'general manager', 'md', 'chairman',
];

const USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.5 Safari/605.1.15',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/125.0.0.0 Safari/537.36',
];

function randomUA(): string {
  return USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
}

function extractStructuredPeople($: cheerio.CheerioAPI, source: string): EnrichedContact[] {
  const contacts: EnrichedContact[] = [];

  // JSON-LD structured data
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const data = JSON.parse($(el).html() ?? '');
      const items = Array.isArray(data) ? data : [data];
      for (const item of items) {
        if (item['@type'] === 'Person' && item.name) {
          contacts.push({
            name: item.name,
            title: item.jobTitle ?? '',
            email: item.email ?? undefined,
            source,
            confidence: 80,
          });
        }
        if (item.employee || item.founder || item.member) {
          const people = [
            ...(Array.isArray(item.employee) ? item.employee : item.employee ? [item.employee] : []),
            ...(Array.isArray(item.founder) ? item.founder : item.founder ? [item.founder] : []),
            ...(Array.isArray(item.member) ? item.member : item.member ? [item.member] : []),
          ];
          for (const p of people) {
            if (p?.name) {
              contacts.push({
                name: p.name,
                title: p.jobTitle ?? '',
                email: p.email ?? undefined,
                source,
                confidence: 75,
              });
            }
          }
        }
      }
    } catch {
      // Invalid JSON-LD
    }
  });

  return contacts;
}

function extractHeuristicPeople($: cheerio.CheerioAPI, pageText: string, source: string): EnrichedContact[] {
  const contacts: EnrichedContact[] = [];

  // Common team card selectors
  const cardSelectors = [
    '.team-member', '.team-card', '.person-card', '.staff-member',
    '.member-card', '.executive', '.leadership-card', '.bio-card',
    '[class*="team-member"]', '[class*="person-card"]', '[class*="staff-card"]',
    '[class*="leadership"]', '[class*="bio"]',
    'article.person', 'article.team', 'div.person', 'li.team-member',
  ];

  for (const sel of cardSelectors) {
    $(sel).each((_, el) => {
      const cardText = $(el).text().replace(/\s+/g, ' ').trim();
      const nameEl = $(el).find('h2, h3, h4, strong, .name, [class*="name"]').first();
      const titleEl = $(el).find('[class*="title"], [class*="role"], [class*="position"], p').first();
      const name = nameEl.text().trim();
      const title = titleEl.text().trim();

      if (name && name.split(' ').length >= 2 && name.length < 60) {
        const emails = extractEmails(cardText);
        const linkedinUrl = $(el).find('a[href*="linkedin.com"]').attr('href');
        const titleLow = title.toLowerCase();
        const isRelevant = TITLE_KEYWORDS.some((kw) => titleLow.includes(kw));
        contacts.push({
          name,
          title,
          email: emails[0],
          linkedin_url: linkedinUrl,
          source,
          confidence: isRelevant ? 70 : 50,
        });
      }
    });
    if (contacts.length >= 20) break;
  }

  // Fallback: regex for "Name - Title" or "Name, Title" patterns in page text
  if (contacts.length === 0) {
    const namePattern = /\b([A-Z][a-z]+ [A-Z][a-z]+(?:\s[A-Z][a-z]+)?)\b[\s,\-–—]+([A-Z][^.!?\n]{5,60})/g;
    let match;
    while ((match = namePattern.exec(pageText)) !== null && contacts.length < 15) {
      const [, name, titleRaw] = match;
      const title = titleRaw.trim();
      const titleLow = title.toLowerCase();
      if (TITLE_KEYWORDS.some((kw) => titleLow.includes(kw))) {
        contacts.push({ name, title, source, confidence: 45 });
      }
    }
  }

  return contacts;
}

export async function crawlCompanyWebsite(
  websiteUrl: string,
  timeoutMs = 15000
): Promise<{ contacts: EnrichedContact[]; emails: string[] }> {
  const contacts: EnrichedContact[] = [];
  const allEmails: string[] = [];

  try {
    const baseUrl = new URL(normalizeUrl(websiteUrl));
    const origin = baseUrl.origin;

    const headers = {
      'User-Agent': randomUA(),
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
    };

    // Try team/about pages in order
    const pagesToTry = TEAM_PAGE_PATTERNS.map((p) => `${origin}${p}`);
    pagesToTry.unshift(normalizeUrl(websiteUrl)); // Also try homepage

    const visited = new Set<string>();

    for (const pageUrl of pagesToTry) {
      if (visited.has(pageUrl)) continue;
      visited.add(pageUrl);

      try {
        const { data: html, status } = await axios.get<string>(pageUrl, {
          headers,
          timeout: timeoutMs,
          maxRedirects: 3,
          validateStatus: (s) => s < 500,
        });

        if (status >= 400) continue;

        const $ = cheerio.load(html);
        const pageText = $('body').text().replace(/\s+/g, ' ');

        // Collect emails from page
        allEmails.push(...extractEmails(pageText));
        allEmails.push(...extractEmails(html));

        // Structured data first
        const structured = extractStructuredPeople($, pageUrl);
        contacts.push(...structured);

        // Heuristic extraction
        const heuristic = extractHeuristicPeople($, pageText, pageUrl);
        contacts.push(...heuristic);

        if (contacts.length > 5) break; // Found enough, stop crawling
      } catch {
        // Page not found or error, try next
      }

      await sleep(randomInt(800, 1800));
    }
  } catch {
    // Domain unreachable
  }

  // Deduplicate contacts by name
  const seen = new Set<string>();
  const unique = contacts.filter((c) => {
    const key = c.name.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const uniqueEmails = [...new Set(allEmails.map((e) => e.toLowerCase()))].filter(
    (e) => !e.includes('example') && !e.includes('test@') && !e.includes('noreply')
  );

  return { contacts: unique.slice(0, 20), emails: uniqueEmails };
}
