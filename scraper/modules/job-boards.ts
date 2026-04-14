// ============================================================
// SFC LeadEngine — Job Board Scrapers
// Indeed, LinkedIn Jobs, Glassdoor, SimplyHired, ZipRecruiter
// Extracts company data + recruiter contacts from job postings
// ============================================================
import * as cheerio from 'cheerio';
import axios from 'axios';
import { sleep, randomInt, extractEmails } from '../../lib/utils';
import type { ScrapedLead, EnrichedContact } from '../../types/index';

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
};

// ─── INDEED ──────────────────────────────────────────────────
export async function scrapeIndeed(
  industry: string,
  city: string,
  country: string
): Promise<ScrapedLead[]> {
  const leads: ScrapedLead[] = [];

  try {
    const query = encodeURIComponent(industry);
    const loc = encodeURIComponent(`${city}, ${country}`);
    const url = `https://www.indeed.com/jobs?q=${query}&l=${loc}&limit=50`;

    const { data: html } = await axios.get<string>(url, { headers: HEADERS, timeout: 20000 });
    const $ = cheerio.load(html);

    $('div.job_seen_beacon, .jobsearch-ResultsList li[class*="css-"]').each((_, el) => {
      const company = $(el).find('[data-testid="company-name"], .companyName').first().text().trim();
      const jobTitle = $(el).find('[data-testid="jobTitle"], .jobTitle a').first().text().trim();
      const location = $(el).find('[data-testid="text-location"], .companyLocation').first().text().trim();
      const text = $(el).text();
      const emails = extractEmails(text);

      if (company) {
        leads.push({
          company,
          city: location || city,
          country,
          industry,
          email: emails[0],
          source: 'indeed',
          raw_data: { job_title: jobTitle },
        });
      }
    });

    // Also check for company pages linked from jobs
    $('a[data-tn-element="companyName"]').each((_, el) => {
      const company = $(el).text().trim();
      const href = $(el).attr('href') ?? '';
      if (company && !leads.find((l) => l.company === company)) {
        leads.push({
          company,
          city,
          country,
          industry,
          source: 'indeed',
          raw_data: { profile_url: `https://www.indeed.com${href}` },
        });
      }
    });
  } catch {
    // Skip
  }

  return dedupByCompany(leads);
}

// ─── GLASSDOOR ───────────────────────────────────────────────
export async function scrapeGlassdoor(
  industry: string,
  city: string,
  country: string
): Promise<ScrapedLead[]> {
  const leads: ScrapedLead[] = [];

  try {
    const query = encodeURIComponent(industry);
    const loc = encodeURIComponent(city);
    const url = `https://www.glassdoor.com/Job/jobs.htm?suggestCount=0&suggestChosen=false&clickSource=searchBtn&typedKeyword=${query}&sc.keyword=${query}&locT=C&locId=&jobType=&locKeyword=${loc}`;

    const { data: html } = await axios.get<string>(url, { headers: HEADERS, timeout: 20000 });
    const $ = cheerio.load(html);

    $('li[data-test="jobListing"], .react-job-listing').each((_, el) => {
      const company = $(el).find('[data-test="employer-name"], .employer-name').first().text().trim();
      const location = $(el).find('[data-test="emp-location"], .location').first().text().trim();
      const rating = $(el).find('[data-test="rating"], .ratingNumber').first().text().trim();
      const size = $(el).find('.employee-count, [data-test="employer-size"]').first().text().trim();
      const text = $(el).text();
      const emails = extractEmails(text);

      if (company) {
        leads.push({
          company,
          city: location || city,
          country,
          industry,
          company_size: size || undefined,
          email: emails[0],
          source: 'glassdoor',
          raw_data: { rating },
        });
      }
    });
  } catch {
    // Skip
  }

  return dedupByCompany(leads);
}

// ─── SIMPLYHIRED ─────────────────────────────────────────────
export async function scrapeSimplyHired(
  industry: string,
  city: string,
  country: string
): Promise<ScrapedLead[]> {
  const leads: ScrapedLead[] = [];

  try {
    const query = encodeURIComponent(industry);
    const loc = encodeURIComponent(city);
    const url = `https://www.simplyhired.com/search?q=${query}&l=${loc}`;

    const { data: html } = await axios.get<string>(url, { headers: HEADERS, timeout: 15000 });
    const $ = cheerio.load(html);

    $('[data-testid="searchSerpJob"], .SerpJob-jobCard').each((_, el) => {
      const company = $(el).find('[data-testid="companyName"], .companyName').first().text().trim();
      const location = $(el).find('[data-testid="searchSerpJobLocation"]').first().text().trim();
      const jobTitle = $(el).find('h3.jobTitle, a.SerpJob-link').first().text().trim();
      const emails = extractEmails($(el).text());

      if (company) {
        leads.push({
          company,
          city: location || city,
          country,
          industry,
          email: emails[0],
          source: 'simplyhired',
          raw_data: { job_title: jobTitle },
        });
      }
    });
  } catch {
    // Skip
  }

  return dedupByCompany(leads);
}

// ─── ZIPRECRUITER ────────────────────────────────────────────
export async function scrapeZipRecruiter(
  industry: string,
  city: string,
  country: string
): Promise<ScrapedLead[]> {
  const leads: ScrapedLead[] = [];

  try {
    const query = encodeURIComponent(industry);
    const loc = encodeURIComponent(city);
    const url = `https://www.ziprecruiter.com/jobs-search?search=${query}&location=${loc}`;

    const { data: html } = await axios.get<string>(url, { headers: HEADERS, timeout: 15000 });
    const $ = cheerio.load(html);

    $('article[class*="job_result"], [class*="job-listing"]').each((_, el) => {
      const company = $(el).find('[class*="company_name"], a[data-name="company"]').first().text().trim();
      const location = $(el).find('[class*="location"]').first().text().trim();
      const jobTitle = $(el).find('h2 a, [class*="job_title"]').first().text().trim();
      const emails = extractEmails($(el).text());

      if (company) {
        leads.push({
          company,
          city: location || city,
          country,
          industry,
          email: emails[0],
          source: 'ziprecruiter',
          raw_data: { job_title: jobTitle },
        });
      }
    });
  } catch {
    // Skip
  }

  return dedupByCompany(leads);
}

// ─── LINKEDIN JOBS (public, no login) ────────────────────────
export async function scrapeLinkedInJobs(
  industry: string,
  city: string,
  country: string
): Promise<ScrapedLead[]> {
  const leads: ScrapedLead[] = [];

  try {
    const keywords = encodeURIComponent(industry);
    const location = encodeURIComponent(`${city}, ${country}`);
    const url = `https://www.linkedin.com/jobs/search/?keywords=${keywords}&location=${location}&f_TPR=r86400`;

    const { data: html } = await axios.get<string>(url, {
      headers: {
        ...HEADERS,
        'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
      },
      timeout: 20000,
    });
    const $ = cheerio.load(html);

    $('.jobs-search__results-list li, .base-card').each((_, el) => {
      const company = $(el).find('.base-search-card__subtitle a, .job-search-card__company-name a').first().text().trim();
      const location = $(el).find('.job-search-card__location').first().text().trim();
      const jobTitle = $(el).find('.base-search-card__title, .job-search-card__title').first().text().trim();
      const companyUrl = $(el).find('.base-search-card__subtitle a').attr('href') ?? '';
      const emails = extractEmails($(el).text());

      if (company) {
        leads.push({
          company,
          city: location || city,
          country,
          industry,
          email: emails[0],
          linkedin: companyUrl.includes('linkedin.com') ? companyUrl : undefined,
          source: 'linkedin_jobs',
          raw_data: { job_title: jobTitle },
        });
      }
    });
  } catch {
    // Skip
  }

  return dedupByCompany(leads);
}

// ─── AGGREGATE ALL JOB BOARDS ────────────────────────────────
export async function scrapeAllJobBoards(
  industry: string,
  city: string,
  country: string
): Promise<ScrapedLead[]> {
  const results = await Promise.allSettled([
    scrapeIndeed(industry, city, country),
    scrapeLinkedInJobs(industry, city, country),
    scrapeGlassdoor(industry, city, country),
    scrapeSimplyHired(industry, city, country),
    scrapeZipRecruiter(industry, city, country),
  ]);

  const all: ScrapedLead[] = [];
  for (const r of results) {
    if (r.status === 'fulfilled') all.push(...r.value);
  }

  return dedupByCompany(all);
}

function dedupByCompany(leads: ScrapedLead[]): ScrapedLead[] {
  const seen = new Set<string>();
  return leads.filter((l) => {
    if (!l.company) return false;
    const key = l.company.toLowerCase().trim();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
