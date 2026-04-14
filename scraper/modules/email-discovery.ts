// ============================================================
// SFC LeadEngine — Email Pattern Discovery + SMTP Verification
// No external API needed — pure DNS + SMTP handshake
// ============================================================
import * as dns from 'dns';
import * as net from 'net';
import { promisify } from 'util';
import type { EmailPattern } from '../../types/index';

const resolveMx = promisify(dns.resolveMx);

// All common corporate email patterns
export const EMAIL_PATTERNS: Array<(f: string, l: string) => string> = [
  (f, l) => `${f}.${l}`,           // 0: john.smith
  (f, l) => `${f[0]}${l}`,         // 1: jsmith
  (f, l) => `${f}`,                // 2: john
  (f, l) => `${f}${l}`,            // 3: johnsmith
  (f, l) => `${f}_${l}`,           // 4: john_smith
  (f, l) => `${f[0]}.${l}`,        // 5: j.smith
  (f, l) => `${l}.${f}`,           // 6: smith.john
  (f, l) => `${l}${f[0]}`,         // 7: smithj
  (f, l) => `${l}`,                // 8: smith
  (f, l) => `${f}.${l[0]}`,        // 9: john.s
  (f, l) => `${f[0]}${l[0]}`,      // 10: js
  (f, l) => `${f[0]}_${l}`,        // 11: j_smith
  (f, l) => `${f}${l[0]}`,         // 12: johns
];

function sanitizeName(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z\s]/g, '')
    .trim();
}

export function detectPatternIndex(email: string, fullName: string): number {
  const [local] = email.toLowerCase().split('@');
  const parts = sanitizeName(fullName).split(/\s+/).filter(Boolean);
  if (parts.length < 2) return -1;
  const [first, last] = parts;

  for (let i = 0; i < EMAIL_PATTERNS.length; i++) {
    if (EMAIL_PATTERNS[i](first, last) === local) return i;
  }
  return -1;
}

export function generateEmail(fullName: string, domain: string, patternIndex: number): string {
  const parts = sanitizeName(fullName).split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  const first = parts[0];
  const last = parts[parts.length - 1];
  const fn = patternIndex >= 0 && patternIndex < EMAIL_PATTERNS.length
    ? EMAIL_PATTERNS[patternIndex]
    : EMAIL_PATTERNS[0];
  return `${fn(first, last)}@${domain}`;
}

export function generateAllCandidates(fullName: string, domain: string): string[] {
  const parts = sanitizeName(fullName).split(/\s+/).filter(Boolean);
  if (parts.length === 0) return [];
  const first = parts[0];
  const last = parts[parts.length - 1];
  if (!first || !last || first === last) return [`${first}@${domain}`];

  return EMAIL_PATTERNS.map((fn) => `${fn(first, last)}@${domain}`)
    .filter((e, i, arr) => arr.indexOf(e) === i); // deduplicate
}

// SMTP handshake — checks if mailbox likely exists
// No email is ever sent. We only do RCPT TO and immediately QUIT.
export async function verifySMTP(email: string, timeoutMs = 8000): Promise<boolean> {
  const [, domain] = email.split('@');
  if (!domain) return false;

  try {
    const mxRecords = await resolveMx(domain);
    if (!mxRecords || mxRecords.length === 0) return false;
    mxRecords.sort((a, b) => a.priority - b.priority);
    const mxHost = mxRecords[0].exchange;

    return new Promise<boolean>((resolve) => {
      const socket = net.createConnection({ host: mxHost, port: 25 });
      let buf = '';
      let step = 0;
      let settled = false;

      const finish = (result: boolean) => {
        if (!settled) {
          settled = true;
          socket.destroy();
          resolve(result);
        }
      };

      socket.setTimeout(timeoutMs);

      socket.on('data', (chunk) => {
        buf += chunk.toString();

        try {
          if (step === 0 && buf.includes('220')) {
            socket.write('EHLO sfc-leadengine.check\r\n');
            step = 1; buf = '';
          } else if (step === 1 && (buf.includes('250') || buf.includes('220'))) {
            socket.write('MAIL FROM:<verify@sfc-leadengine.check>\r\n');
            step = 2; buf = '';
          } else if (step === 2 && buf.includes('250')) {
            socket.write(`RCPT TO:<${email}>\r\n`);
            step = 3; buf = '';
          } else if (step === 3) {
            const ok = /^25[012]/m.test(buf);
            finish(ok);
          }
        } catch {
          finish(false);
        }
      });

      socket.on('error', () => finish(false));
      socket.on('timeout', () => finish(false));
      socket.on('close', () => { if (!settled) finish(false); });
    });
  } catch {
    return false;
  }
}

// Batch: verify list and return only valid ones
export async function verifyBatch(
  emails: string[],
  concurrency = 5
): Promise<Map<string, boolean>> {
  const results = new Map<string, boolean>();
  for (let i = 0; i < emails.length; i += concurrency) {
    const chunk = emails.slice(i, i + concurrency);
    const settled = await Promise.allSettled(chunk.map((e) => verifySMTP(e)));
    for (let j = 0; j < chunk.length; j++) {
      const res = settled[j];
      results.set(chunk[j], res.status === 'fulfilled' ? res.value : false);
    }
    // Brief pause between batches to avoid hammering MX servers
    await new Promise((r) => setTimeout(r, 500));
  }
  return results;
}

export type { EmailPattern };
