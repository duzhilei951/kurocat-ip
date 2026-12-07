#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '..');

function parseArgs(argv) {
  const args = {
    upstream: 'qianyiai/KuroCat',
    origin: 'duzhilei951/kurocat-ip',
    ecosystem: ['CherryHQ/cherry-studio'],
    sinceDate: '2026-12-01T00:00:00Z',
    out: '',
    json: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--upstream' && argv[i + 1]) args.upstream = argv[++i];
    else if (a === '--origin' && argv[i + 1]) args.origin = argv[++i];
    else if (a === '--since' && argv[i + 1]) args.sinceDate = argv[++i];
    else if (a === '--out' && argv[i + 1]) args.out = argv[++i];
    else if (a === '--json') args.json = true;
  }
  return args;
}

function readLocalVersion() {
  try {
    const pkg = JSON.parse(readFileSync(resolve(repoRoot, 'package.json'), 'utf8'));
    return pkg.version || 'unknown';
  } catch {
    return 'unknown';
  }
}

async function fetchJson(url, token) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'kurocat-ip-patrol/1.0',
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(15000) });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status} for ${url}: ${text.slice(0, 160)}`);
  }
  return res.json();
}

function resolveToken() {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN.trim();
  if (process.env.GH_TOKEN) return process.env.GH_TOKEN.trim();
  const candidates = [
    'gh',
    'C:\\Program Files\\GitHub CLI\\gh.exe',
    `${process.env.LOCALAPPDATA || ''}\\Programs\\GitHub CLI\\bin\\gh.exe`,
  ].filter(Boolean);
  for (const bin of candidates) {
    if (bin !== 'gh' && !existsSync(bin)) continue;
    try {
      const out = execFileSync(bin, ['auth', 'token'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
      if (out) return out;
    } catch {
      // ignore missing gh or unauthenticated CLI
    }
  }
  return '';
}

function summarizeBody(body, maxLines = 6) {
  if (!body) return [];
  return body
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('|') && !line.startsWith('>'))
    .slice(0, maxLines);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const token = resolveToken();
  const localVersion = readLocalVersion();
  const warnings = [];

  let upstreamRelease = null;
  let upstreamCommits = [];
  let originRelease = null;
  let originIssues = [];
  const ecosystemUpdates = [];

  try {
    upstreamRelease = await fetchJson(`https://api.github.com/repos/${args.upstream}/releases/latest`, token);
  } catch (err) {
    warnings.push(`Upstream release check failed: ${err.message}`);
  }

  try {
    upstreamCommits = await fetchJson(
      `https://api.github.com/repos/${args.upstream}/commits?per_page=15`,
      token,
    );
  } catch (err) {
    warnings.push(`Upstream commits check failed: ${err.message}`);
  }

  try {
    originRelease = await fetchJson(`https://api.github.com/repos/${args.origin}/releases/latest`, token);
  } catch (err) {
    warnings.push(`Origin release check failed: ${err.message}`);
  }

  try {
    const rawIssues = await fetchJson(
      `https://api.github.com/repos/${args.origin}/issues?state=open&per_page=20`,
      token,
    );
    originIssues = rawIssues.filter(
      (item) => !item.pull_request && !(item.labels || []).some((l) => l.name === 'upstream-patrol'),
    );
  } catch (err) {
    warnings.push(`Origin issues check failed: ${err.message}`);
  }

  for (const ecoRepo of args.ecosystem) {
    try {
      const rel = await fetchJson(`https://api.github.com/repos/${ecoRepo}/releases/latest`, token);
      ecosystemUpdates.push({
        repo: ecoRepo,
        tag: rel.tag_name,
        publishedAt: rel.published_at,
        url: rel.html_url,
      });
    } catch (err) {
      warnings.push(`Ecosystem release check failed (${ecoRepo}): ${err.message}`);
    }
  }

  const newerCommits = Array.isArray(upstreamCommits)
    ? upstreamCommits.filter((c) => (c.commit?.committer?.date || '') >= args.sinceDate)
    : [];

  const hasNewUpstreamTag =
    Boolean(upstreamRelease?.tag_name) &&
    upstreamRelease.tag_name.replace(/^v/, '') !== localVersion.replace(/^v/, '') &&
    upstreamRelease.tag_name !== 'v5.2.0';

  const result = {
    checkedAt: new Date().toISOString(),
    localVersion,
    origin: args.origin,
    originLatestRelease: originRelease?.tag_name || null,
    upstream: args.upstream,
    upstreamLatestRelease: upstreamRelease
      ? {
          tag: upstreamRelease.tag_name,
          publishedAt: upstreamRelease.published_at,
          url: upstreamRelease.html_url,
          highlights: summarizeBody(upstreamRelease.body),
        }
      : null,
    recentUpstreamCommits: newerCommits.slice(0, 10).map((c) => ({
      sha: c.sha?.slice(0, 7),
      date: c.commit?.committer?.date,
      message: (c.commit?.message || '').split('\n')[0],
      url: c.html_url,
    })),
    openUserIssues: originIssues.map((i) => ({
      number: i.number,
      title: i.title,
      url: i.html_url,
      updatedAt: i.updated_at,
    })),
    ecosystemUpdates,
    actionNeeded: hasNewUpstreamTag || newerCommits.length > 0 || originIssues.length > 0,
    warnings,
  };

  let outputText = '';
  if (args.json) {
    outputText = `${JSON.stringify(result, null, 2)}\n`;
  } else {
    const lines = [
      `# KuroCat-IP Upstream & Health Patrol`,
      ``,
      `- **Checked at**: \`${result.checkedAt}\``,
      `- **Local package version**: \`v${localVersion}\` (GitHub latest: \`${result.originLatestRelease || 'none'}\`)`,
      `- **Upstream latest release (\`${args.upstream}\`)**: ${
        result.upstreamLatestRelease
          ? `[\`${result.upstreamLatestRelease.tag}\`](${result.upstreamLatestRelease.url}) (${result.upstreamLatestRelease.publishedAt})`
          : '_unavailable_'
      }`,
      ``,
      `## Recent Upstream Commits (\`>= ${args.sinceDate}\`)`,
    ];

    if (result.recentUpstreamCommits.length === 0) {
      lines.push(`- No upstream commits found since \`${args.sinceDate}\`.`);
    } else {
      for (const c of result.recentUpstreamCommits) {
        lines.push(`- [\`${c.sha}\`](${c.url}) ${c.message} _(${c.date})_`);
      }
    }

    lines.push('', `## Open User Issues (\`${args.origin}\`)`);
    if (result.openUserIssues.length === 0) {
      lines.push(`- None open.`);
    } else {
      for (const issue of result.openUserIssues) {
        lines.push(`- #${issue.number}: [${issue.title}](${issue.url})`);
      }
    }

    lines.push('', `## Ecosystem Radar`);
    if (result.ecosystemUpdates.length === 0) {
      lines.push(`- No ecosystem updates fetched.`);
    } else {
      for (const eco of result.ecosystemUpdates) {
        lines.push(`- \`${eco.repo}\`: [\`${eco.tag}\`](${eco.url}) _(${eco.publishedAt})_`);
      }
    }

    if (warnings.length > 0) {
      lines.push('', `## Warnings`);
      for (const w of warnings) lines.push(`- ${w}`);
    }
    outputText = `${lines.join('\n')}\n`;
  }

  if (args.out) {
    writeFileSync(resolve(process.cwd(), args.out), outputText, 'utf8');
  }
  process.stdout.write(outputText);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
