# SFC LeadEngine

**Global B2B Lead Generation Platform by SyedFarazCorp**

Automated scraping across 195 countries, 20 cities each, 19 industries. Powered by Playwright stealth, Supabase, and Next.js 14.

---

## Quick Start

### 1. Clone & Install
```bash
git clone https://github.com/your-org/sfc-leadengine.git
cd sfc-leadengine
npm install
npx playwright install chromium
```

### 2. Configure Environment
```bash
cp .env.example .env.local
```
Edit `.env.local` and fill in your Supabase credentials:
```
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

### 3. Set up Supabase Database
Run the following SQL in your Supabase SQL editor:

```sql
CREATE TABLE leads (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  full_name TEXT, designation TEXT, company TEXT, industry TEXT,
  email TEXT UNIQUE, phone TEXT, whatsapp TEXT, country TEXT, city TEXT,
  website TEXT, linkedin TEXT, twitter TEXT, facebook TEXT,
  instagram TEXT, youtube TEXT, company_size TEXT, revenue_estimate TEXT,
  founded_year TEXT, address TEXT, verified BOOLEAN DEFAULT false,
  source TEXT, raw_data JSONB, scraped_at TIMESTAMPTZ DEFAULT now(),
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE scrape_jobs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  country TEXT, city TEXT, industry TEXT, source TEXT,
  status TEXT DEFAULT 'pending', records_found INT DEFAULT 0,
  records_inserted INT DEFAULT 0, started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);

-- Indexes
CREATE INDEX idx_leads_designation ON leads(designation);
CREATE INDEX idx_leads_country ON leads(country);
CREATE INDEX idx_leads_city ON leads(city);
CREATE INDEX idx_leads_industry ON leads(industry);
CREATE INDEX idx_leads_company ON leads(company);
CREATE INDEX idx_leads_email ON leads(email);
CREATE INDEX idx_leads_full_text ON leads
  USING gin(to_tsvector('english',
  coalesce(full_name,'') || ' ' || coalesce(company,'') || ' ' ||
  coalesce(designation,'') || ' ' || coalesce(industry,'')));

-- RLS
ALTER TABLE leads ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read"   ON leads FOR SELECT USING (true);
CREATE POLICY "insert" ON leads FOR INSERT WITH CHECK (true);
ALTER TABLE scrape_jobs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "all"    ON scrape_jobs USING (true) WITH CHECK (true);
```

### 4. Development
```bash
# Start frontend
npm run dev

# Start scraper (separate terminal)
npm run scraper
```

### 5. Production Build
```bash
npm run build
npm start
```

---

## Oracle Cloud Ubuntu Deployment

### One-Command Deploy
```bash
chmod +x deploy.sh
./deploy.sh
```

This script:
- Installs Node.js 20, PM2, TypeScript
- Installs Playwright Chromium with all system dependencies
- Builds the Next.js app
- Starts both processes with PM2 (auto-restart on crash)
- Configures PM2 to start on system reboot

### Manual Setup (if needed)
```bash
# System deps
sudo apt update && sudo apt install -y nodejs npm
sudo npm install -g pm2 tsx

# Playwright
npx playwright install chromium
npx playwright install-deps

# Build & start
npm install && npm run build
mkdir -p logs
pm2 start ecosystem.config.js
pm2 save && pm2 startup
```

---

## Monitoring

```bash
# View all processes
pm2 status

# Tail all logs
pm2 logs

# Tail scraper log only
pm2 logs sfc-leadengine-scraper

# Tail web log only
pm2 logs sfc-leadengine-web

# Restart scraper
pm2 restart sfc-leadengine-scraper

# Stop everything
pm2 stop all

# Monitor in real-time
pm2 monit
```

Log files are also written to:
- `logs/scraper.log` — detailed scraper activity
- `logs/scraper-error.log` — scraper errors
- `logs/web-error.log` — web server errors

---

## API Reference

### `POST /api/search`
Search leads with filters.

**Body:**
```json
{
  "industry": "Dental",
  "designation": "CEO",
  "country": "United States",
  "city": "New York",
  "company": "",
  "company_size": "11-50",
  "verified_only": false,
  "page": 1,
  "limit": 50,
  "sort_by": "created_at",
  "sort_order": "desc"
}
```

**Response:** `{ leads[], total, page, pages, query_time_ms }`

### `GET /api/stats`
Live statistics for dashboard.

### `GET /api/export?industry=Dental&country=UAE`
Download CSV of filtered leads (up to 50,000).

### `POST /api/export/excel`
Download Excel file. Same body as search.

### `GET /api/jobs`
Last 50 scrape jobs with status.

### `POST /api/scrape/trigger`
Manually trigger a scrape job.
```json
{ "country": "UAE", "city": "Dubai", "industry": "Dental" }
```

---

## Adding New Scraping Sources

1. Open `scraper/engine.ts`
2. Add a new private method:
```typescript
private async scrapeMySource(country: string, city: string, industry: string): Promise<ScrapedLead[]> {
  const page = await this.newPage();
  const leads: ScrapedLead[] = [];
  try {
    await page.goto(`https://mysource.com/search?q=${encodeURIComponent(industry)}&loc=${encodeURIComponent(city)}`);
    // ... extract data ...
    leads.push({ company, email, phone, source: 'my_source' });
  } catch {
    // skip
  } finally {
    await page.context().close();
  }
  return leads;
}
```
3. Add it to the `scrapers` array in the `scrape()` method
4. Add the source name to `SCRAPER_SOURCES` in `scraper/targets.ts`

---

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Your Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Supabase anon/public key |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Supabase service role key (server-side only) |
| `SCRAPER_DELAY_MIN` | No | Min delay between requests in ms (default: 2000) |
| `SCRAPER_DELAY_MAX` | No | Max delay between requests in ms (default: 5000) |
| `SCRAPER_RETRY_ATTEMPTS` | No | Retry count per source (default: 3) |
| `SCRAPER_BATCH_SIZE` | No | DB insert batch size (default: 100) |
| `SCRAPER_CRON_INTERVAL` | No | Cron expression (default: `0 */4 * * *`) |
| `COMPANIES_HOUSE_API_KEY` | No | UK Companies House API key (free registration) |

---

## Tech Stack

- **Frontend:** Next.js 14 (App Router) + TypeScript + Tailwind CSS
- **Database:** Supabase (PostgreSQL)
- **Scraper:** Playwright + playwright-extra stealth plugin + Cheerio
- **Scheduler:** node-cron
- **Charts:** Recharts
- **Process Manager:** PM2
- **Runtime:** Node.js 20

---

## License

Proprietary — SyedFarazCorp. For authorized use only.
