// ============================================================
// SFC LeadEngine — Free IP Rotator
// Fetches proxies from multiple public sources, rotates per request
// ============================================================
import axios from 'axios';

interface Proxy {
  host: string;
  port: number;
  protocol: 'http';
  lastUsed: number;
  failures: number;
}

const PROXY_SOURCES = [
  'https://api.proxyscrape.com/v2/?request=displayproxies&protocol=http&timeout=5000&country=all&ssl=all&anonymity=all',
  'https://www.proxy-list.download/api/v1/get?type=http',
  'https://raw.githubusercontent.com/TheSpeedX/PROXY-List/master/http.txt',
  'https://raw.githubusercontent.com/ShiftyTR/Proxy-List/master/http.txt',
  'https://raw.githubusercontent.com/monosans/proxy-list/main/proxies/http.txt',
  'https://raw.githubusercontent.com/clarketm/proxy-list/master/proxy-list-raw.txt',
  'https://raw.githubusercontent.com/sunny9577/proxy-scraper/master/proxies.txt',
  'https://raw.githubusercontent.com/roosterkid/openproxylist/main/HTTPS_RAW.txt',
];

const MAX_FAILURES = 3;
const REFRESH_INTERVAL_MS = 25 * 60 * 1000; // 25 min
const MAX_PROXY_POOL = 600;

class IPRotator {
  private proxies: Proxy[] = [];
  private currentIndex = 0;
  private lastRefresh = 0;
  private refreshing = false;

  async getProxy(): Promise<Proxy | null> {
    if (!this.refreshing && Date.now() - this.lastRefresh > REFRESH_INTERVAL_MS) {
      this.refreshProxies().catch(() => {});
    }

    if (this.proxies.length === 0) {
      await this.refreshProxies();
    }

    const working = this.proxies.filter((p) => p.failures < MAX_FAILURES);
    if (working.length === 0) {
      await this.refreshProxies();
      return null;
    }

    const proxy = working[this.currentIndex % working.length];
    this.currentIndex = (this.currentIndex + 1) % working.length;
    proxy.lastUsed = Date.now();
    return proxy;
  }

  markFailed(proxy: Proxy): void {
    proxy.failures++;
  }

  markSuccess(proxy: Proxy): void {
    proxy.failures = Math.max(0, proxy.failures - 1);
  }

  proxyUrl(proxy: Proxy): string {
    return `${proxy.protocol}://${proxy.host}:${proxy.port}`;
  }

  get poolSize(): number {
    return this.proxies.filter((p) => p.failures < MAX_FAILURES).length;
  }

  private async refreshProxies(): Promise<void> {
    if (this.refreshing) return;
    this.refreshing = true;

    const fresh: Proxy[] = [];

    await Promise.allSettled(
      PROXY_SOURCES.map(async (url) => {
        try {
          const { data } = await axios.get<string>(url, { timeout: 12000 });
          for (const line of data.split('\n')) {
            const trimmed = line.trim();
            if (!trimmed || trimmed.startsWith('#')) continue;
            const parts = trimmed.split(':');
            if (parts.length < 2) continue;
            const host = parts[0].trim();
            const port = parseInt(parts[1].trim(), 10);
            if (!host || isNaN(port) || port < 1 || port > 65535) continue;
            // Basic IPv4 validation
            if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) continue;
            fresh.push({ host, port, protocol: 'http', lastUsed: 0, failures: 0 });
          }
        } catch {
          // Source unavailable
        }
      })
    );

    // Deduplicate
    const seen = new Set<string>();
    const unique = fresh.filter((p) => {
      const key = `${p.host}:${p.port}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    // Shuffle
    for (let i = unique.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [unique[i], unique[j]] = [unique[j], unique[i]];
    }

    if (unique.length > 0) {
      // Preserve known-good proxies from old pool
      const goodOld = this.proxies.filter((p) => p.failures === 0 && p.lastUsed > 0);
      const merged = [...goodOld, ...unique].slice(0, MAX_PROXY_POOL);
      this.proxies = merged;
      this.currentIndex = 0;
    }

    this.lastRefresh = Date.now();
    this.refreshing = false;
  }
}

export const ipRotator = new IPRotator();
export type { Proxy };
