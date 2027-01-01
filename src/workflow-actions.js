import { workflowLines } from './setup-versions.js';

const workflow = /^\.github\/workflows\/[^/]+\.ya?ml$/;
const usesLine = /^(["']?)uses\1\s*:\s*(["']?)([\w.-]+\/[\w.-]+)(?:\/[\w./-]+)?@v?(\d+)(?:\.\d+)*\2\s*(?:#.*)?$/;

// The first major of each action that does not need Node.js 12 or 16, taken from
// "runs.using" in its action.yml. GitHub has retired both runtimes.
const supportedSince = new Map(Object.entries({
  'actions/cache': 4,
  'actions/checkout': 4,
  'actions/configure-pages': 4,
  'actions/deploy-pages': 3,
  'actions/download-artifact': 4,
  'actions/github-script': 7,
  'actions/labeler': 5,
  'actions/setup-dotnet': 4,
  'actions/setup-go': 5,
  'actions/setup-java': 4,
  'actions/setup-node': 4,
  'actions/setup-python': 5,
  'actions/stale': 9,
  'actions/upload-artifact': 4
}));

/**
 * Find steps in GitHub Actions workflows that pin an outdated major version of
 * a well-known action. Other actions, branches and commit hashes are skipped.
 */
export function outdatedActions(entries) {
  const outdated = [];
  for (const [path, text] of entries) {
    if (!workflow.test(path)) continue;
    const uses = [];
    for (const { line, rest } of workflowLines(text)) {
      const [, , , action, major] = usesLine.exec(rest) ?? [];
      const since = supportedSince.get(action?.toLowerCase());
      if (since && Number(major) < since) uses.push({ line, action, major: Number(major), since });
    }
    if (uses.length) outdated.push({ path, uses });
  }
  return outdated;
}

const stripComment = text => text.replace(/\s+#.*$/, '').trim();
const keyMatch = (rest, name) => new RegExp(`^(["']?)${name}\\1\\s*:(.*)$`).exec(rest);

// Find the line where a workflow declares a pull_request trigger, or 0 if it does not.
function pullRequestTriggerLine(lines) {
  for (let i = 0; i < lines.length; i++) {
    const { column, item, line, rest } = lines[i];
    if (column !== 0 || item >= 0) continue;
    const match = keyMatch(rest, 'on');
    if (!match) continue;
    const after = stripComment(match[2]);
    if (after) {
      if (/^(["']?)pull_request\1$/.test(after)) return line;
      if (after.startsWith('[') || after.startsWith('{')) {
        const close = after.startsWith('[') ? ']' : '}';
        let flow = after;
        let flowLine = line;
        for (let j = i + 1; !flow.includes(close) && j < lines.length; j++) {
          const part = stripComment(lines[j].rest);
          if (/\bpull_request\b/.test(part) && flowLine === line) flowLine = lines[j].line;
          flow += ' ' + part;
        }
        const end = flow.lastIndexOf(close);
        const body = flow.slice(1, end >= 0 ? end : flow.length);
        if (after.startsWith('[')) {
          if (body.split(',').some(entry => /^(["']?)pull_request\1$/.test(entry.trim()))) return flowLine;
        } else if (/(?:^|,)\s*(["']?)pull_request\1\s*:/.test(body)) {
          return flowLine;
        }
      }
      return 0;
    }
    let childCol = -1;
    let listIndent = -1;
    for (let j = i + 1; j < lines.length; j++) {
      const next = lines[j];
      if (next.column <= 0) break;
      if (next.item >= 0) {
        if (listIndent < 0) listIndent = next.item;
        if (next.item === listIndent && /^(["']?)pull_request\1$/.test(stripComment(next.rest))) return next.line;
      } else {
        if (childCol < 0) childCol = next.column;
        if (next.column === childCol && keyMatch(next.rest, 'pull_request')) return next.line;
      }
    }
    return 0;
  }
  return 0;
}

// A workflow is covered when it sets top-level concurrency, or sets concurrency on every job.
function hasConcurrency(lines) {
  let jobsIndex = -1;
  for (let i = 0; i < lines.length; i++) {
    const { column, item, rest } = lines[i];
    if (column !== 0 || item >= 0) continue;
    if (keyMatch(rest, 'concurrency')) return true;
    if (keyMatch(rest, 'jobs')) jobsIndex = i;
  }
  if (jobsIndex < 0) return false;

  let jobCol = -1;
  let propCol = -1;
  let jobs = 0;
  let currentHasConcurrency = false;
  let allJobsCovered = true;
  for (let i = jobsIndex + 1; i < lines.length; i++) {
    const { column, item, rest } = lines[i];
    if (column <= 0) break;
    if (jobCol < 0) jobCol = column;
    if (column === jobCol && item < 0 && /^["']?[\w-]+["']?\s*:/.test(rest)) {
      if (jobs > 0 && !currentHasConcurrency) allJobsCovered = false;
      jobs++;
      propCol = -1;
      currentHasConcurrency = false;
      continue;
    }
    if (jobs > 0 && column > jobCol && item < 0) {
      if (propCol < 0) propCol = column;
      if (column === propCol && keyMatch(rest, 'concurrency')) currentHasConcurrency = true;
    }
  }
  return jobs > 0 && allJobsCovered && currentHasConcurrency;
}

/**
 * Find pull_request GitHub Actions workflows that define no concurrency group.
 */
export function missingWorkflowConcurrency(entries) {
  const missing = [];
  for (const [path, text] of entries) {
    if (!workflow.test(path)) continue;
    const lines = workflowLines(text);
    const line = pullRequestTriggerLine(lines);
    if (line && !hasConcurrency(lines)) missing.push({ path, line });
  }
  return missing;
}
