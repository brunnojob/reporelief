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

function renderComment(findings) {
  const lines = [
    STICKY_MARKER,
    '## RepoRelief PR upkeep',
    '',
    `This pull request introduces ${findings.length} new RepoRelief finding${findings.length === 1 ? '' : 's'}.`,
    ''
  ];
  for (const finding of findings) {
    lines.push(`### [${finding.priority}] ${singleLine(finding.title)}`, '');
    lines.push(...finding.evidence.map(item => `- ${singleLine(item)}`), '');
    lines.push(singleLine(finding.action), '');
  }
  lines.push('_Static filename and link checks only; not measured coverage or proof of correctness._', '');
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

export function findStickyComment(comments, marker = STICKY_MARKER) {
  return (comments ?? []).find(comment => typeof comment?.body === 'string' && comment.body.includes(marker)) ?? null;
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
  apiBase = 'https://api.github.com', fetchImpl = globalThis.fetch, marker = STICKY_MARKER
}) {
  if (!token) throw new Error('A GitHub token is required to post a PR comment.');
  if (!repository) throw new Error('A repository (owner/name) is required.');
  if (!prNumber) throw new Error('A pull request number is required.');
  if (!body?.trim()) throw new Error('Comment body must not be empty.');
  const base = String(apiBase).replace(/\/+$/, '');
  const commentsUrl = `${base}/repos/${repository}/issues/${prNumber}/comments`;
  const finalBody = body.includes(marker) ? body : `${marker}\n${body}`;
  let page = 1;
  let existing = null;
  while (!existing) {
    const comments = await githubRequest(fetchImpl, `${commentsUrl}?per_page=100&page=${page}`, { token });
    if (!Array.isArray(comments)) break;
    existing = findStickyComment(comments, marker);
    if (existing || comments.length < 100) break;
    page++;
  }
  if (existing) {
    const comment = await githubRequest(fetchImpl, `${base}/repos/${repository}/issues/comments/${existing.id}`, {
      method: 'PATCH', token, body: { body: finalBody }
    });
    return { action: 'updated', id: existing.id, comment };
  }
  const comment = await githubRequest(fetchImpl, commentsUrl, { method: 'POST', token, body: { body: finalBody } });
  return { action: 'created', id: comment?.id, comment };
}
