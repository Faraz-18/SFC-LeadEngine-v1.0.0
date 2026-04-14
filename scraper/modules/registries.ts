// ============================================================
// SFC LeadEngine — Government Business Registries
// SEC EDGAR, Companies House UK, OpenCorporates, All 50 US States
// All free, no API keys required
// ============================================================
import axios from 'axios';
import * as cheerio from 'cheerio';
import { sleep, randomInt } from '../../lib/utils';
import type { ScrapedLead, EnrichedContact } from '../../types/index';

const JSON_HEADERS = {
  'User-Agent': 'SFCLeadEngine/1.0 contact@sfccorp.com',
  Accept: 'application/json',
};

// ─── SEC EDGAR — US Public Companies + Executive Names ───────
export async function scrapeSecEdgar(
  industry: string,
  limit = 40
): Promise<ScrapedLead[]> {
  const leads: ScrapedLead[] = [];

  try {
    // Full-text search
    const q = encodeURIComponent(industry);
    const url = `https://efts.sec.gov/LATEST/search-index?q=${q}&forms=10-K,DEF%2014A&dateRange=custom&startdt=2020-01-01`;
    const { data } = await axios.get(url, { headers: JSON_HEADERS, timeout: 15000 });

    const hits = (data as { hits?: { hits?: unknown[] } })?.hits?.hits ?? [];
    for (const hit of hits.slice(0, limit) as { _source?: Record<string, unknown> }[]) {
      const src = hit._source ?? {};
      const company = String(src.entity_name ?? '');
      if (!company) continue;

      leads.push({
        company,
        country: 'United States',
        source: 'sec_edgar',
        raw_data: {
          cik: src.file_num,
          sic: src.biz_states,
          filed: src.file_date,
        },
      });
    }

    // Also get executive names from DEF 14A proxy statements
    const proxyUrl = `https://efts.sec.gov/LATEST/search-index?q=${q}&forms=DEF%2014A&dateRange=custom&startdt=2022-01-01`;
    const { data: proxyData } = await axios.get(proxyUrl, { headers: JSON_HEADERS, timeout: 15000 });
    const proxyHits = (proxyData as { hits?: { hits?: unknown[] } })?.hits?.hits ?? [];

    for (const hit of proxyHits.slice(0, 20) as { _source?: Record<string, unknown> }[]) {
      const src = hit._source ?? {};
      const company = String(src.entity_name ?? '');
      const existing = leads.find((l) => l.company === company);
      if (existing) {
        existing.raw_data = { ...existing.raw_data, has_proxy_statement: true };
      }
    }
  } catch {
    // Skip
  }

  return leads;
}

// Fetch executive names from a specific company's SEC filings
export async function getSecExecutives(cik: string): Promise<EnrichedContact[]> {
  const contacts: EnrichedContact[] = [];

  try {
    const url = `https://data.sec.gov/submissions/CIK${cik.padStart(10, '0')}.json`;
    const { data } = await axios.get(url, { headers: JSON_HEADERS, timeout: 10000 });

    const officers: Array<{ name?: string; title?: string }> = data?.insiderTransactionForOwnerExists
      ? []
      : (data?.officers ?? []);

    for (const officer of officers) {
      if (officer.name) {
        contacts.push({
          name: officer.name,
          title: officer.title ?? 'Executive',
          source: 'sec_edgar',
          confidence: 90,
        });
      }
    }
  } catch {
    // Skip
  }

  return contacts;
}

// ─── COMPANIES HOUSE UK — Director Names ─────────────────────
export async function scrapeCompaniesHouseDirectors(
  companyNumber: string
): Promise<EnrichedContact[]> {
  const contacts: EnrichedContact[] = [];

  try {
    const apiKey = process.env.COMPANIES_HOUSE_API_KEY ?? '';
    const auth = apiKey
      ? `Basic ${Buffer.from(`${apiKey}:`).toString('base64')}`
      : '';

    const headers: Record<string, string> = { 'User-Agent': 'SFCLeadEngine/1.0' };
    if (auth) headers['Authorization'] = auth;

    const url = `https://api.company-information.service.gov.uk/company/${companyNumber}/officers`;
    const { data } = await axios.get(url, { headers, timeout: 10000 });

    const items = ((data as { items?: unknown[] })?.items ?? []) as Array<{
      name?: string;
      officer_role?: string;
      resigned_on?: string;
    }>;

    for (const item of items) {
      if (item.name && !item.resigned_on) {
        contacts.push({
          name: item.name.split(',').reverse().map((s: string) => s.trim()).join(' '),
          title: item.officer_role ?? 'Director',
          source: 'companies_house',
          confidence: 92,
        });
      }
    }
  } catch {
    // Skip
  }

  return contacts;
}

// ─── OPENCORPORATES — Global Directors (free tier) ───────────
export async function scrapeOpenCorporatesDirectors(
  companyName: string,
  jurisdictionCode: string
): Promise<EnrichedContact[]> {
  const contacts: EnrichedContact[] = [];

  try {
    const q = encodeURIComponent(companyName);
    const url = `https://api.opencorporates.com/v0.4/companies/search?q=${q}&jurisdiction_code=${jurisdictionCode}&per_page=5`;
    const { data } = await axios.get(url, { timeout: 10000 });

    const companies = ((data as { results?: { companies?: unknown[] } })?.results?.companies ?? []) as Array<{
      company?: { company_number?: string; jurisdiction_code?: string };
    }>;

    for (const item of companies.slice(0, 2)) {
      const c = item.company;
      if (!c?.company_number || !c?.jurisdiction_code) continue;

      // Fetch officers for this company
      await sleep(randomInt(500, 1000));
      try {
        const officerUrl = `https://api.opencorporates.com/v0.4/companies/${c.jurisdiction_code}/${c.company_number}/officers`;
        const { data: officerData } = await axios.get(officerUrl, { timeout: 10000 });
        const officers = ((officerData as { results?: { officers?: unknown[] } })?.results?.officers ?? []) as Array<{
          name?: string; position?: string; end_date?: string;
        }>;

        for (const o of officers) {
          if (o.name && !o.end_date) {
            contacts.push({
              name: o.name,
              title: o.position ?? 'Director',
              source: 'opencorporates',
              confidence: 88,
            });
          }
        }
      } catch {
        // Skip officers fetch
      }
    }
  } catch {
    // Skip
  }

  return contacts;
}

// ─── ALL 50 US STATE REGISTRIES ──────────────────────────────
// Each state has a public business registry. We use their search APIs/pages.

const US_STATE_REGISTRIES: Record<string, string> = {
  AL: 'https://sos.alabama.gov/government-records/business-entity-records',
  AK: 'https://cbswebk12.commerce.alaska.gov/CBS/Ent/Search.aspx',
  AZ: 'https://ecorp.azcc.gov/EntitySearch/Index',
  AR: 'https://www.sos.arkansas.gov/corps/search_all.php',
  CA: 'https://bizfileonline.sos.ca.gov/search/business',
  CO: 'https://www.sos.state.co.us/biz/BusinessEntityCriteriaExt.do',
  CT: 'https://business.ct.gov/',
  DE: 'https://icis.corp.delaware.gov/Ecorp/EntitySearch/NameSearch.aspx',
  FL: 'https://search.sunbiz.org/Inquiry/CorporationSearch/ByName',
  GA: 'https://ecorp.sos.ga.gov/BusinessSearch',
  HI: 'https://hbe.ehawaii.gov/documents/search.html',
  ID: 'https://sosbiz.idaho.gov/search/business',
  IL: 'https://apps.ilsos.gov/businessentitysearch/',
  IN: 'https://inbiz.in.gov/BOS/Home/Index',
  IA: 'https://sos.iowa.gov/search/business/(S(placeholder))/search.aspx',
  KS: 'https://www.sos.ks.gov/businesses/businesses.html',
  KY: 'https://web.sos.ky.gov/ftsearch/',
  LA: 'https://coraweb.sos.la.gov/CommercialSearch/CommercialSearch.aspx',
  ME: 'https://www.maine.gov/sos/cec/corp/lookup.html',
  MD: 'https://egov.maryland.gov/BusinessExpress/EntitySearch',
  MA: 'https://corp.sec.state.ma.us/CorpWeb/CorpSearch/CorpSearch.aspx',
  MI: 'https://cofs.lara.state.mi.us/SearchApi/Search/Search',
  MN: 'https://mblsportal.sos.state.mn.us/Business/Search',
  MS: 'https://corp.sos.ms.gov/corp/portal/c/page/corpBusinessIdSearch/portal.aspx',
  MO: 'https://bsd.sos.mo.gov/BusinessEntity/BESearch.aspx',
  MT: 'https://app.mt.gov/bes/',
  NE: 'https://www.nebraska.gov/sos/corp/corpsearch.cgi',
  NV: 'https://esos.nv.gov/EntitySearch/OnlineEntitySearch',
  NH: 'https://quickstart.sos.nh.gov/online/Account/LandingPage',
  NJ: 'https://www.njportal.com/DOR/BusinessNameSearch/',
  NM: 'https://portal.sos.state.nm.us/BFS/online/CorporationFormation',
  NY: 'https://apps.dos.ny.gov/publicInquiry/',
  NC: 'https://www.sosnc.gov/online_services/search/by_title/_Business_Registration',
  ND: 'https://firststop.sos.nd.gov/search/business',
  OH: 'https://businesssearch.ohiosos.gov/',
  OK: 'https://www.sos.ok.gov/corp/corpsearch.aspx',
  OR: 'https://sos.oregon.gov/business/pages/find.aspx',
  PA: 'https://www.corporations.pa.gov/search/corpsearch',
  RI: 'https://business.sos.ri.gov/CorpWeb/CorpSearch/CorpSearch.aspx',
  SC: 'https://businessfilings.sc.gov/BusinessFiling/Entity/Search',
  SD: 'https://sosenterprise.sd.gov/BusinessServices/Business/FilingSearch.aspx',
  TN: 'https://tnbear.tn.gov/ECommerce/FilingSearch.aspx',
  TX: 'https://mycpa.cpa.state.tx.us/coa/coaSearchBtn',
  UT: 'https://secure.utah.gov/bes/index.html',
  VT: 'https://bizfilings.vermont.gov/online/DatabrokerInquiry/SearchBusiness',
  VA: 'https://cis.scc.virginia.gov/',
  WA: 'https://ccfs.sos.wa.gov/#/',
  WV: 'https://apps.wv.gov/SOS/BusinessEntitySearch/',
  WI: 'https://www.wdfi.org/apps/CorpSearch/Search.aspx',
  WY: 'https://wyobiz.wyo.gov/Business/FilingSearch.aspx',
};

// Florida SunBiz has a clean API-like interface — good reference
export async function scrapeFloridaSunBiz(
  industry: string,
  limit = 30
): Promise<ScrapedLead[]> {
  const leads: ScrapedLead[] = [];

  try {
    const query = encodeURIComponent(industry);
    const url = `https://search.sunbiz.org/Inquiry/CorporationSearch/ByName?inquiryType=EntityName&inquiryDirectionType=ForwardList&searchNameOrder=DENTAL${query}&aggregateId=&searchTerm=${query}&listNameOrder=`;

    const { data: html } = await axios.get<string>(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 Chrome/126.0.0.0 Safari/537.36' },
      timeout: 15000,
    });
    const $ = cheerio.load(html);

    $('table.list tr').each((i, el) => {
      if (i === 0) return; // skip header
      const cols = $(el).find('td');
      const name = $(cols[0]).text().trim();
      const status = $(cols[1]).text().trim();
      const filedDate = $(cols[2]).text().trim();

      if (name) {
        leads.push({
          company: name,
          city: 'Florida',
          country: 'United States',
          source: 'florida_sunbiz',
          raw_data: { status, filed: filedDate },
        });
      }
    });
  } catch {
    // Skip
  }

  return leads.slice(0, limit);
}

// Delaware — most companies incorporate here
export async function scrapeDelawareRegistry(
  companyName: string
): Promise<ScrapedLead[]> {
  const leads: ScrapedLead[] = [];

  try {
    const url = `https://icis.corp.delaware.gov/Ecorp/EntitySearch/NameSearch.aspx`;
    const { data: html } = await axios.get<string>(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 Chrome/126.0.0.0 Safari/537.36' },
      timeout: 15000,
    });
    const $ = cheerio.load(html);

    $('table#Entity_Results tr').each((i, el) => {
      if (i === 0) return;
      const cols = $(el).find('td');
      const name = $(cols[0]).text().trim();
      const type = $(cols[1]).text().trim();
      const status = $(cols[2]).text().trim();

      if (name) {
        leads.push({
          company: name,
          country: 'United States',
          source: 'delaware_registry',
          raw_data: { type, status },
        });
      }
    });
  } catch {
    // Skip
  }

  return leads;
}

// California Business Search (largest US state registry)
export async function scrapeCaliforniaRegistry(
  keyword: string,
  limit = 40
): Promise<ScrapedLead[]> {
  const leads: ScrapedLead[] = [];

  try {
    const url = `https://bizfileonline.sos.ca.gov/api/Records/businesssearch?SearchValue=${encodeURIComponent(keyword)}&SearchType=NAME&OrderBy=NAME&OrderDirection=ASC&StartIndex=0&NumRecords=${limit}`;

    const { data } = await axios.get(url, {
      headers: { ...JSON_HEADERS, Accept: 'application/json' },
      timeout: 15000,
    });

    const records = ((data as { hits?: unknown[] })?.hits ?? []) as Array<{
      BUSNAM?: string; STS?: string; FXAGNT?: string; ADRSTR?: string; ADRCTY?: string;
    }>;

    for (const r of records) {
      if (r.BUSNAM) {
        leads.push({
          company: r.BUSNAM,
          city: r.ADRCTY || 'California',
          country: 'United States',
          address: r.ADRSTR,
          source: 'california_registry',
          raw_data: { status: r.STS, agent: r.FXAGNT },
        });
      }
    }
  } catch {
    // Skip
  }

  return leads;
}

// Texas Comptroller (franchise tax database)
export async function scrapeTexasRegistry(
  keyword: string,
  limit = 40
): Promise<ScrapedLead[]> {
  const leads: ScrapedLead[] = [];

  try {
    const url = `https://mycpa.cpa.state.tx.us/coa/coaSearch.do?name=${encodeURIComponent(keyword)}&Tin=&city=&zip=&country=0000&pageNumber=0&dataSize=${limit}&detailsPage=coaSearchDetails`;

    const { data: html } = await axios.get<string>(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 Chrome/126.0.0.0 Safari/537.36' },
      timeout: 15000,
    });
    const $ = cheerio.load(html);

    $('table#table1 tr').each((i, el) => {
      if (i === 0) return;
      const cols = $(el).find('td');
      const name = $(cols[0]).text().trim();
      const city = $(cols[2]).text().trim();
      const status = $(cols[5]).text().trim();

      if (name) {
        leads.push({
          company: name,
          city: city || 'Texas',
          country: 'United States',
          source: 'texas_registry',
          raw_data: { status },
        });
      }
    });
  } catch {
    // Skip
  }

  return leads;
}

// New York DOS (Secretary of State)
export async function scrapeNewYorkRegistry(
  keyword: string
): Promise<ScrapedLead[]> {
  const leads: ScrapedLead[] = [];

  try {
    const url = `https://apps.dos.ny.gov/publicInquiry/EntitySearch?searchType=BeginsWith&searchValue=${encodeURIComponent(keyword)}`;
    const { data: html } = await axios.get<string>(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 Chrome/126.0.0.0 Safari/537.36' },
      timeout: 15000,
    });
    const $ = cheerio.load(html);

    $('table.entitySearch tr').each((i, el) => {
      if (i === 0) return;
      const cols = $(el).find('td');
      const name = $(cols[0]).text().trim();
      const type = $(cols[1]).text().trim();
      const county = $(cols[3]).text().trim();

      if (name) {
        leads.push({
          company: name,
          city: county || 'New York',
          country: 'United States',
          source: 'newyork_registry',
          raw_data: { type },
        });
      }
    });
  } catch {
    // Skip
  }

  return leads;
}

// ─── AGGREGATE REGISTRIES ─────────────────────────────────────
export async function scrapeAllRegistries(
  industry: string,
  country: string
): Promise<ScrapedLead[]> {
  const all: ScrapedLead[] = [];

  if (country === 'United States') {
    const results = await Promise.allSettled([
      scrapeSecEdgar(industry),
      scrapeFloridaSunBiz(industry),
      scrapeCaliforniaRegistry(industry),
      scrapeTexasRegistry(industry),
      scrapeNewYorkRegistry(industry),
    ]);
    for (const r of results) {
      if (r.status === 'fulfilled') all.push(...r.value);
    }
  }

  return all;
}

export { US_STATE_REGISTRIES };
