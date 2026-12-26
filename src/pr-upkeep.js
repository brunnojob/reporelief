export const STICKY_MARKER = '<!-- reporelief:pr-upkeep -->';
const singleLine = value => String(value).replace(/[\r\n]/g, ' ');

function findingUnits(finding) {
  if (finding?.id === 'tests.mapping') {
    return (finding.evidence ?? []).map(path => ({ key: `tests.mapping:${path}`, evidence: path }));
  }
  if (finding?.id?.startsWith('docs.link:')) {
    const evidence = finding.evidence?.[0] ?? '';
    const match = /^(.+?):(\d+): (.*?) -> (.+)$/.exec(evidence);
    const key = match ? `docs.link:${match[1]}|${match[3]}|${match[4]}` : finding.id;
    return [{ key, evidence }];
  }
  return [];
}

export function findNewPrFindings(baseReport, headReport) {
  const remaining = new Map();
  for (const finding of baseReport?.findings ?? []) {
    for (const unit of findingUnits(finding)) {
      remaining.set(unit.key, (remaining.get(unit.key) ?? 0) + 1);
    }
  }
  const fresh = [];
  for (const finding of headReport?.findings ?? []) {
    const evidence = [];
    for (const unit of findingUnits(finding)) {
      const count = remaining.get(unit.key) ?? 0;
      if (count > 0) remaining.set(unit.key, count - 1);
      else evidence.push(unit.evidence);
    }
    if (evidence.length) fresh.push({ ...finding, evidence });
  }
  return fresh;
}

function codeSpan(value) {
  const text = singleLine(value).replace(/[\x00-\x1f\x7f]/g, ' ');
  const longest = (text.match(/`+/g) ?? []).reduce((length, run) => Math.max(length, run.length), 0);
  const fence = '`'.repeat(longest + 1);
  return fence + ' ' + text + ' ' + fence;
}

function renderComment(findings) {
  const title = 'This pull request introduces ' + findings.length + ' new RepoRelief finding' +
    (findings.length === 1 ? '.' : 's.');
  const lines = [STICKY_MARKER, '## RepoRelief PR upkeep', '', title, ''];
  const footer = '_Static filename and link checks only. For full details, see the scan artifact._';
  const byteLimit = 60_000;
  let bytes = Buffer.byteLength(lines.join('\n') + footer) + 4;
  for (const finding of findings) {
    const heading = '### [' + finding.priority + '] ' + singleLine(finding.title);
    bytes += Buffer.byteLength(heading) + 2;
    if (bytes > byteLimit) break;
    lines.push(heading, '');
    for (const item of finding.evidence) {
      const row = '- ' + codeSpan(item);
      bytes += Buffer.byteLength(row) + 1;
      if (bytes > byteLimit) break;
      lines.push(row);
    }
    lines.push('');
  }
  lines.push(footer, '');
  return lines.join('\n');
}

export function buildPrPayload(baseReport, headReport) {
  const findings = findNewPrFindings(baseReport, headReport);
  return {
    schemaVersion: 1,
    hasNewIssues: findings.length > 0,
    count: findings.length,
    findings,
    body: findings.length ? renderComment(findings) : ''
  };
}

function findStickyComment(comments, marker, author) {
  return comments.find(comment =>
    comment.user?.login === author && comment.body?.startsWith(marker + '\n')) ?? null;
}

async function githubRequest(fetchImpl, url, { method = 'GET', token, body } = {}) {
  const headers = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'X-GitHub-Api-Version': '2022-11-28'
  };
  const init = { method, headers };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  const response = await fetchImpl(url, init);
  if (!response.ok) {
    let detail = '';
    try { detail = await response.text(); } catch { /* status code still helps */ }
    const error = new Error(`GitHub API ${response.status} for ${url}${detail ? `: ${detail}` : ''}`);
    error.status = response.status;
    throw error;
  }
  return response.status === 204 ? null : response.json();
}

export async function postStickyComment({
  token, repository, prNumber, body,
  apiBase = 'https://api.github.com', fetchImpl = globalThis.fetch, marker = STICKY_MARKER,
  commentAuthor = 'github-actions[bot]'
}) {
  if (!token) throw new Error('A GitHub token is required to post a PR comment.');
  if (!/^[a-z0-9_.-]+\/[a-z0-9_.-]+$/i.test(repository ?? '')) throw new Error('A repository (owner/name) is required.');
  if (!/^[1-9]\d*$/.test(String(prNumber))) throw new Error('A pull request number is required.');
  const hasNewIssues = Boolean(body?.trim());
  const base = String(apiBase).replace(/\/+$/, '');
  const commentsUrl = `${base}/repos/${repository}/issues/${prNumber}/comments`;
  const resolvedBody = '## RepoRelief PR upkeep\n\nThis pull request has no new RepoRelief findings.';
  const content = hasNewIssues ? body : resolvedBody;
  const finalBody = content.startsWith(marker + '\n') ? content : marker + '\n' + content;
  let page = 1;
  let existing = null;
  while (!existing) {
    const comments = await githubRequest(fetchImpl, `${commentsUrl}?per_page=100&page=${page}`, { token });
    if (!Array.isArray(comments)) break;
    existing = findStickyComment(comments, marker, commentAuthor);
    if (existing || comments.length < 100) break;
    page++;
  }
  if (existing) {
    if (existing.body === finalBody) return { action: 'unchanged', id: existing.id };
    const comment = await githubRequest(fetchImpl, `${base}/repos/${repository}/issues/comments/${existing.id}`, {
      method: 'PATCH', token, body: { body: finalBody }
    });
    return { action: 'updated', id: existing.id, comment };
  }
  if (!hasNewIssues) return { action: 'skipped' };
  const comment = await githubRequest(fetchImpl, commentsUrl, { method: 'POST', token, body: { body: finalBody } });
  return { action: 'created', id: comment?.id, comment };
}
