import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const mode = args.includes('--staged')
  ? 'staged'
  : args.includes('--pre-push')
  ? 'pre-push'
  : 'all';

const FORBIDDEN_FILE_PATTERNS = [
  /(^|\/)\.env$/i,
  /(^|\/)\.env\.(?!example$|sample$|template$).+/i,
  /(^|\/)\.vercel(\/|$)/i,
  /\.(pem|key|p12|pfx)$/i,
];

const SECRET_PATTERNS = [
  {
    name: 'MongoDB Connection URI with credentials',
    regex: /mongodb(?:\+srv)?:\/\/(?!<user(?:name)?>|<db_user>|your[_-])[^\s'"`<>:@/]+:[^\s'"`<>@/]+@[^\s'"`<>]+/i,
  },
  {
    name: 'Private Key Block',
    regex: /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----/,
  },
  {
    name: 'GitHub Personal Access Token',
    regex: /\b(?:ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/,
  },
  {
    name: 'AWS Access Key ID',
    regex: /\bAKIA[0-9A-Z]{16}\b/,
  },
  {
    name: 'Google / Gemini API Key',
    regex: /\bAIza[0-9A-Za-z\-_]{35}\b/,
  },
  {
    name: 'Vercel Token',
    regex: /\bvercel_[A-Za-z0-9_]{16,}\b/i,
  },
];

function git(cmdArgs) {
  return execFileSync('git', cmdArgs, { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 });
}

function isForbiddenPath(filePath) {
  const normalized = filePath.replace(/\\/g, '/');
  return FORBIDDEN_FILE_PATTERNS.some((rx) => rx.test(normalized));
}

function scanText(text, sourceLabel, findings) {
  const lines = text.split(/\r?\n/);
  lines.forEach((line, idx) => {
    for (const pattern of SECRET_PATTERNS) {
      if (pattern.regex.test(line)) {
        findings.push(`${sourceLabel}:${idx + 1} — ${pattern.name}`);
      }
    }
  });
}

function scanDiffAddedLines(diffText, findings) {
  let currentFile = 'unknown';
  for (const line of diffText.split(/\r?\n/)) {
    if (line.startsWith('+++ b/')) {
      currentFile = line.slice(6);
      continue;
    }
    if (line.startsWith('+') && !line.startsWith('+++')) {
      const addedContent = line.slice(1);
      for (const pattern of SECRET_PATTERNS) {
        if (pattern.regex.test(addedContent)) {
          findings.push(`${currentFile} (added line) — ${pattern.name}`);
        }
      }
    }
  }
}

const findings = [];

if (mode === 'staged') {
  const stagedFiles = git(['diff', '--cached', '--name-only', '--diff-filter=ACMR'])
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  for (const file of stagedFiles) {
    if (isForbiddenPath(file)) {
      findings.push(`${file} — Sensitive file (.env / key / .vercel) must never be committed`);
    }
  }

  if (stagedFiles.length > 0) {
    const stagedDiff = git(['diff', '--cached', '--unified=0', '--', ...stagedFiles]);
    scanDiffAddedLines(stagedDiff, findings);
  }
} else if (mode === 'pre-push') {
  const stdin = fs.readFileSync(0, 'utf8').trim();
  const ZERO_SHA = '0000000000000000000000000000000000000000';
  const lines = stdin ? stdin.split(/\r?\n/) : [];

  for (const line of lines) {
    const [, localSha, , remoteSha] = line.trim().split(/\s+/);
    if (!localSha || localSha === ZERO_SHA) continue;

    const range = remoteSha && remoteSha !== ZERO_SHA ? `${remoteSha}..${localSha}` : localSha;
    const commits = git(['rev-list', range])
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);

    for (const sha of commits) {
      const files = git(['diff-tree', '--no-commit-id', '--name-only', '-r', '--root', sha])
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);

      for (const file of files) {
        if (isForbiddenPath(file)) {
          findings.push(`Commit ${sha.slice(0, 7)} (${file}) — Forbidden sensitive file`);
        }
      }

      const patch = git(['show', '--format=', '--unified=0', sha]);
      scanDiffAddedLines(patch, findings);
    }
  }
} else {
  const trackedFiles = git(['ls-files'])
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  for (const file of trackedFiles) {
    if (isForbiddenPath(file)) {
      findings.push(`${file} — Sensitive file is tracked by git`);
      continue;
    }
    if (file.endsWith('package-lock.json') || /\.(png|jpe?g|gif|webp|ico|pdf|woff2?)$/i.test(file)) {
      continue;
    }
    const fullPath = path.resolve(process.cwd(), file);
    if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
      const content = fs.readFileSync(fullPath, 'utf8');
      scanText(content, file, findings);
    }
  }
}

if (findings.length > 0) {
  console.error('\n[SECURITY BLOCK] Potential secret or sensitive file detected:\n');
  for (const issue of findings) {
    console.error(`  - ${issue}`);
  }
  console.error('\nRemove hardcoded credentials (use environment variables in server/.env or Vercel)');
  console.error('and keep .env files untracked before committing or pushing.\n');
  process.exit(1);
}

console.log(`[secret-scan] Passed (${mode}): no exposed credentials or .env files found.`);
