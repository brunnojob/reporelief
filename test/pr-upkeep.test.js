import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { analyze } from '../src/analyze.js';
import { buildPrPayload, postStickyComment } from '../src/pr-upkeep.js';

const cli = fileURLToPath(new URL('../bin/pr-upkeep.js', import.meta.url));

test('reports only new broken links and newly orphaned source files', () => {
  const baseFiles = {
    'README.md': 'Setup Usage Testing',
    'docs/a.md': '[old](./absent.md)',
    'src/old.js': '',
    'test/old.test.js': '',
    'src/untested.js': ''
  };
  const headFiles = {
    ...baseFiles,
    'docs/a.md': '\n\n[old](./absent.md)\n[new](./missing.md)',
    'src/fresh.js': '// TODO',
    'src/novel.js': '',
    'src/untested.js': ''
  };
  delete headFiles['test/old.test.js'];
  const base = analyze(baseFiles, [], Object.keys(baseFiles));
  const head = analyze(headFiles, [], Object.keys(headFiles));
  const payload = buildPrPayload(base, head);
  assert.equal(payload.hasNewIssues, true);
  assert.equal(payload.count, 2);
  assert.deepEqual(
    payload.findings.find(finding => finding.id.startsWith('docs.link:')).evidence,
    ['docs/a.md:4: ./missing.md -> docs/missing.md']
  );
  assert.deepEqual(
    payload.findings.find(finding => finding.id === 'tests.mapping').evidence,
    ['src/old.js', 'src/fresh.js', 'src/novel.js']
  );
  assert.match(payload.body, /<!-- reporelief:pr-upkeep -->/);
  assert.doesNotMatch(payload.body, /untested\.js|TODO/);
  const clean = buildPrPayload(base, base);
  assert.deepEqual([clean.hasNewIssues, clean.count, clean.body], [false, 0, '']);
});

test('creates or updates one sticky comment', async () => {
  const calls = [];
  const other = { id: 7, body: '<!-- reporelief:pr-upkeep -->\nfirst', user: { login: 'contributor' } };
  const bot = { login: 'github-actions[bot]' };
  let comments = [other];
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url, method: init.method ?? 'GET', body: init.body && JSON.parse(init.body) });
    if ((init.method ?? 'GET') === 'GET') return new Response(JSON.stringify(comments));
    if (init.method === 'PATCH') {
      const body = JSON.parse(init.body).body;
      comments = [other, { id: 9, body, user: bot }];
      return new Response(JSON.stringify(comments[1]));
    }
    comments = [other, { id: 9, body: JSON.parse(init.body).body, user: bot }];
    return new Response(JSON.stringify(comments[1]), { status: 201 });
  };
  const clean = await postStickyComment({
    token: 't', repository: 'o/r', prNumber: 3, body: '', fetchImpl
  });
  assert.equal(clean.action, 'skipped');
  assert.equal(calls.at(-1).method, 'GET');

  const created = await postStickyComment({
    token: 't', repository: 'o/r', prNumber: 3, body: 'first', fetchImpl
  });
  assert.deepEqual([created.action, created.id], ['created', 9]);
  assert.match(comments[1].body, /<!-- reporelief:pr-upkeep -->\nfirst/);
  const updated = await postStickyComment({
    token: 't', repository: 'o/r', prNumber: 3, body: 'second', fetchImpl
  });
  assert.deepEqual([updated.action, updated.id], ['updated', 9]);
  assert.equal(calls.at(-1).method, 'PATCH');
  assert.equal(calls.at(-1).url, 'https://api.github.com/repos/o/r/issues/comments/9');
  assert.equal(comments.length, 2);
  assert.match(comments[1].body, /\nsecond$/);

  const resolved = await postStickyComment({
    token: 't', repository: 'o/r', prNumber: 3, body: '', fetchImpl
  });
  assert.equal(resolved.action, 'updated');
  assert.match(comments[1].body, /no new RepoRelief findings/);
  const cleanAgain = await postStickyComment({
    token: 't', repository: 'o/r', prNumber: 3, body: '', fetchImpl
  });
  assert.equal(cleanAgain.action, 'unchanged');
  assert.equal(calls.at(-1).method, 'GET');

});

test('CLI scans git revisions and skips commenting when nothing is new', async () => {
  const root = await mkdtemp(join(tmpdir(), 'reporelief-pr-'));
  const env = { ...process.env, GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.com', GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 'test@example.com' };
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', env, stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    git('init');
    await writeFile(join(root, 'README.md'), 'Setup Usage Testing\n');
    git('add', '.');
    git('commit', '-m', 'base');
    const base = git('rev-parse', 'HEAD').trim();
    await mkdir(join(root, 'docs'));
    await writeFile(join(root, 'docs/guide.md'), '# Guide\n[missing](./setup.md)\n');
    await writeFile(join(root, 'src.js'), 'export const value = 1;\n');
    git('add', '.');
    git('commit', '-m', 'head');
    const output = join(root, 'pr-comment.json');
    const githubOutput = join(root, 'github-output.txt');
    const log = execFileSync(
      process.execPath,
      [cli, 'scan', '--base-ref', base, '--head-ref', 'HEAD', '--output', output],
      { encoding: 'utf8', cwd: root, env: { ...process.env, GITHUB_OUTPUT: githubOutput } }
    );
    assert.match(log, /2 new findings/);
    const payload = JSON.parse(await readFile(output, 'utf8'));
    assert.equal(payload.hasNewIssues, true);
    assert.equal(payload.count, 2);
    assert.match(payload.body, /docs\/guide\.md:2: \.\/setup\.md -> docs\/setup\.md/);
    assert.match(payload.body, /src\.js/);
    assert.match(await readFile(githubOutput, 'utf8'), /has-new-issues=true\ncount=2\ncomment-file=/);
    const skipped = join(root, 'skipped.json');
    await writeFile(skipped, JSON.stringify({ schemaVersion: 1, hasNewIssues: false, body: '' }));
    const commentLog = execFileSync(
      process.execPath,
      [cli, 'comment', '--comment-file', skipped],
      { encoding: 'utf8', env: { ...process.env, GITHUB_TOKEN: '', GH_TOKEN: '', PR_NUMBER: '', GITHUB_REPOSITORY: '' } }
    );
    assert.match(commentLog, /skipping PR comment/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('scan compares the merge base and applies each revision’s repository configuration', async () => {
  const root = await mkdtemp(join(tmpdir(), 'reporelief-pr-config-'));
  const git = (...args) => execFileSync('git', [
    '-C', root, '-c', 'user.name=Fixture', '-c', 'user.email=test@example.com',
    '-c', 'commit.gpgsign=false', ...args
  ], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    git('init', '-b', 'main');
    await writeFile(join(root, 'README.md'), 'Setup usage testing\n[existing](old.md)\n');
    await writeFile(join(root, '.reporeliefrc.json'), JSON.stringify({ ignore: ['generated/**'] }));
    git('add', '.');
    git('commit', '-m', 'common ancestor');

    git('switch', '-c', 'feature');
    await mkdir(join(root, 'generated'));
    await writeFile(join(root, 'generated', 'skip.js'), '');
    await writeFile(join(root, 'README.md'), 'Setup usage testing\n\n[existing](old.md)\n[new](new.md)\n');
    git('add', '.');
    git('commit', '-m', 'feature adds one broken link');

    git('switch', 'main');
    await writeFile(join(root, 'old.md'), '# Old');
    git('add', '.');
    git('commit', '-m', 'main fixes the existing link');

    const output = join(root, 'payload.json');
    execFileSync(process.execPath, [cli, 'scan', '--base-ref', 'main', '--head-ref', 'feature', '--output', output], {
      cwd: root, encoding: 'utf8', env: { ...process.env, GITHUB_OUTPUT: '' }
    });
    const payload = JSON.parse(await readFile(output, 'utf8'));
    assert.equal(payload.count, 1);
    assert.match(payload.body, /new\.md/);
    assert.doesNotMatch(payload.body, /old\.md|skip\.js/);
    assert.equal(git('branch', '--show-current').trim(), 'main');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
