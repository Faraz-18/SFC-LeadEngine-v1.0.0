// ============================================================
// SFC LeadEngine — GitHub Company Profile Crawler
// Finds company orgs, employee profiles, commit emails
// GitHub API is free (60 req/hour unauthenticated, 5000 with token)
// ============================================================
import axios from 'axios';
import type { EnrichedContact } from '../../types/index';
import { sleep, randomInt, extractDomain } from '../../lib/utils';

const GH_API = 'https://api.github.com';

function getHeaders(): Record<string, string> {
  const token = process.env.GITHUB_TOKEN;
  return {
    Accept: 'application/vnd.github.v3+json',
    'User-Agent': 'SFCLeadEngine/1.0',
    ...(token ? { Authorization: `token ${token}` } : {}),
  };
}

interface GHUser {
  login: string;
  name?: string;
  email?: string;
  bio?: string;
  company?: string;
  blog?: string;
  location?: string;
  html_url: string;
}

interface GHMember {
  login: string;
  html_url: string;
}

interface GHSearchResult {
  items: GHUser[];
  total_count: number;
}

// Find GitHub org for a company domain
export async function findGitHubOrg(domain: string): Promise<string | null> {
  try {
    const cleanDomain = extractDomain(domain);
    const companyName = cleanDomain.split('.')[0];

    // Search GitHub for orgs matching the domain
    const url = `${GH_API}/search/users?q=${encodeURIComponent(companyName)}+type:org&per_page=5`;
    const { data } = await axios.get<GHSearchResult>(url, {
      headers: getHeaders(),
      timeout: 10000,
    });

    for (const item of data.items) {
      // Check if this org's website matches the domain
      try {
        const { data: orgData } = await axios.get<{ blog?: string; email?: string }>(
          `${GH_API}/orgs/${item.login}`,
          { headers: getHeaders(), timeout: 8000 }
        );
        const blog = orgData.blog ?? '';
        if (blog && (blog.includes(cleanDomain) || extractDomain(blog) === cleanDomain)) {
          return item.login;
        }
      } catch {}
      await sleep(randomInt(300, 600));
    }

    return null;
  } catch {
    return null;
  }
}

// Get members of a GitHub org and their contact info
export async function getOrgMembers(
  orgLogin: string,
  limit = 30
): Promise<EnrichedContact[]> {
  const contacts: EnrichedContact[] = [];

  try {
    const url = `${GH_API}/orgs/${orgLogin}/members?per_page=${Math.min(limit, 30)}`;
    const { data: members } = await axios.get<GHMember[]>(url, {
      headers: getHeaders(),
      timeout: 10000,
    });

    for (const member of members.slice(0, 15)) {
      try {
        await sleep(randomInt(200, 500));
        const { data: user } = await axios.get<GHUser>(
          `${GH_API}/users/${member.login}`,
          { headers: getHeaders(), timeout: 8000 }
        );

        if (user.name && user.name.split(' ').length >= 2) {
          const titleHint = user.bio
            ? user.bio.match(/\b(CTO|CEO|Founder|Co-Founder|Engineer|Developer|Director|Head of|VP|Lead|Senior)\b/i)?.[0] ?? 'Engineer'
            : 'Engineer';

          contacts.push({
            name: user.name,
            title: titleHint,
            email: user.email ?? undefined,
            linkedin_url: undefined,
            source: 'github',
            confidence: user.email ? 82 : 55,
          });
        }
      } catch {}
    }
  } catch {
    // Skip
  }

  return contacts;
}

// Search GitHub for users who mention a company in their profile
export async function searchGitHubUsers(
  companyName: string,
  limit = 20
): Promise<EnrichedContact[]> {
  const contacts: EnrichedContact[] = [];

  try {
    const query = encodeURIComponent(`${companyName} in:company`);
    const url = `${GH_API}/search/users?q=${query}&per_page=${Math.min(limit, 30)}`;
    const { data } = await axios.get<GHSearchResult>(url, {
      headers: getHeaders(),
      timeout: 10000,
    });

    for (const user of data.items.slice(0, 10)) {
      await sleep(randomInt(300, 600));
      try {
        const { data: profile } = await axios.get<GHUser>(
          `${GH_API}/users/${user.login}`,
          { headers: getHeaders(), timeout: 8000 }
        );

        if (profile.name && profile.name.split(' ').length >= 2) {
          const titleHint = profile.bio
            ? profile.bio.match(/\b(CTO|CEO|Founder|Co-Founder|Engineer|Developer|Director|Head of|VP|Lead|Senior)\b/i)?.[0] ?? 'Developer'
            : 'Developer';

          contacts.push({
            name: profile.name,
            title: titleHint,
            email: profile.email ?? undefined,
            source: 'github',
            confidence: profile.email ? 78 : 50,
          });
        }
      } catch {}
    }
  } catch {
    // Skip
  }

  return contacts;
}

// Extract emails from public git commits (public repos only)
export async function getCommitEmails(
  orgLogin: string,
  limit = 5
): Promise<Array<{ name: string; email: string }>> {
  const found: Array<{ name: string; email: string }> = [];

  try {
    // Get top repos
    const { data: repos } = await axios.get<Array<{ name: string; fork: boolean }>>(
      `${GH_API}/orgs/${orgLogin}/repos?sort=updated&per_page=10`,
      { headers: getHeaders(), timeout: 10000 }
    );

    const ownRepos = repos.filter((r) => !r.fork).slice(0, limit);

    for (const repo of ownRepos) {
      await sleep(randomInt(300, 700));
      try {
        const { data: commits } = await axios.get<Array<{
          commit: {
            author: { name: string; email: string };
          };
        }>>(
          `${GH_API}/repos/${orgLogin}/${repo.name}/commits?per_page=5`,
          { headers: getHeaders(), timeout: 8000 }
        );

        for (const c of commits) {
          const { name, email } = c.commit.author;
          if (
            email &&
            !email.includes('noreply') &&
            !email.includes('users.noreply') &&
            !email.includes('@github.com') &&
            name
          ) {
            found.push({ name, email });
          }
        }
      } catch {}
    }
  } catch {
    // Skip
  }

  // Deduplicate
  const seen = new Set<string>();
  return found.filter((f) => {
    if (seen.has(f.email)) return false;
    seen.add(f.email);
    return true;
  });
}

// Main export: enrich a company with GitHub data
export async function enrichFromGitHub(
  companyName: string,
  websiteDomain?: string
): Promise<EnrichedContact[]> {
  const contacts: EnrichedContact[] = [];

  let orgLogin: string | null = null;

  // Try to find org via domain first
  if (websiteDomain) {
    orgLogin = await findGitHubOrg(websiteDomain);
    await sleep(randomInt(500, 1000));
  }

  if (orgLogin) {
    // Get org members
    const members = await getOrgMembers(orgLogin);
    contacts.push(...members);

    // Get commit emails
    await sleep(randomInt(500, 1000));
    const commitAuthors = await getCommitEmails(orgLogin);
    for (const author of commitAuthors) {
      if (!contacts.find((c) => c.email === author.email)) {
        contacts.push({
          name: author.name,
          title: 'Developer',
          email: author.email,
          source: 'github_commits',
          confidence: 85,
        });
      }
    }
  } else {
    // Fall back to user search
    const users = await searchGitHubUsers(companyName);
    contacts.push(...users);
  }

  return contacts.slice(0, 20);
}
