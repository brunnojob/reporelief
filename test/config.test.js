import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { link, mkdir, mkdtemp, unlink, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyze } from '../src/analyze.js';

const cli = fileURLToPath(new URL('../bin/reporelief.js', import.meta.url));
const name = '.reporeliefrc.json';
const config = {
  ignore: ['**/generated/**', 'scratch/*.js'],
  testPatterns: [{ source: 'packages/{package}/src/{path}.ts', test: 'packages/{package}/checks/{path}.case.ts' }],
  severity: { 'docs.link': 'high', debt: 'off', 'ci.missing': 'low' }
};
const files = {
  'packages/shop/src/auth/user.ts': '// TODO',
  'packages/shop/checks/auth/user.case.ts': '',
  'packages/admin/src/auth/user.ts': '',
  'packages/shop/generated/never.ts': '// TODO',
  'generated/never.ts': '',
  'scratch/untracked.js': '',
  'scratch/deep/keep.js': '',
  'README.md': 'Setup, testing, usage\n[excluded](generated/missing.js)\n[broken](guide.md)',
  [name]: JSON.stringify(config)
};

test('root config maps custom tests without matching another package and ignores changed paths', () => {
  const changed = Object.keys(files).filter(p => p.includes('/src/') || p.includes('generated/'));
  const report = analyze(files, changed);
  assert.equal(report.summary.sourceFiles, 3);
  assert.equal(report.summary.testFiles, 1);
  assert.deepEqual(report.changePlan.changed, ['packages/shop/src/auth/user.ts', 'packages/admin/src/auth/user.ts']);
  assert.deepEqual(report.changePlan.relatedTests, ['packages/shop/checks/auth/user.case.ts']);
  const finding = id => report.findings.find(f => f.id === id);
  assert.deepEqual(finding('tests.mapping').evidence, ['packages/admin/src/auth/user.ts', 'scratch/deep/keep.js']);
  assert.equal(finding('ci.missing').priority, 'low');
  assert.ok(!report.findings.some(f => f.id.startsWith('debt:')));
  assert.deepEqual(report.findings.filter(f => f.id.startsWith('docs.link:')).map(f => [f.priority, f.evidence]),
    [['high', ['README.md:3: guide.md -> guide.md']]]);
});

test('CLI auto-loads root config, an explicit config replaces it, and missing defaults stay silent', async t => {
  const root = await mkdtemp(join(tmpdir(), 'reporelief-config-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const run = (...args) => spawnSync(process.execPath, [cli, root, ...args], { encoding: 'utf8', cwd: root });
  const read = (...args) => {
    const result = run('--json', ...args);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, '');
    return JSON.parse(result.stdout);
  };
  await writeFile(join(root, 'a.js'), '// TODO');
  assert.ok(read().findings.some(f => f.id === 'debt:a.js'));
  await writeFile(join(root, name), JSON.stringify({ severity: { debt: 'off' } }));
  assert.ok(!read().findings.some(f => f.id === 'debt:a.js'));
  await writeFile(join(root, 'other.json'), JSON.stringify({ severity: { debt: 'high' } }));
  assert.equal(read('--config', 'other.json').findings.find(f => f.id === 'debt:a.js').priority, 'high');
  assert.match(run('--init-checklist', '--config', 'other.json').stdout, /## High priority[^#]*a\.js:1/);
  for (const bad of ['{', 'null', '{"ignore":"src"}', '{"severity":{"debt":"critical"}}',
    '{"testPatterns":[{"source":"src/{path}.js","test":"unrelated.js"}]}']) {
    await writeFile(join(root, name), bad);
    const result = run('--json');
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /\.reporeliefrc\.json/);
  }
  assert.notEqual(run('--config', 'missing.json').status, 0);
  assert.notEqual(run('--config').status, 0);
});


test('ignoring a directory keeps its files out of the CLI scan budget', async t => {
  const root = await mkdtemp(join(tmpdir(), 'reporelief-ignore-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const generated = join(root, 'generated');
  await mkdir(generated);
  const first = join(generated, '0.js');
  await writeFile(first, Buffer.alloc(500000, 'x'));
  for (let i = 1; i < 41; i++) await link(first, join(generated, `${i}.js`));
  const run = () => spawnSync(process.execPath, [cli, root, '--json'], { encoding: 'utf8' });
  await writeFile(join(root, name), JSON.stringify({ ignore: ['**/generated/**'] }));
  const filtered = run();
  assert.equal(filtered.status, 0, filtered.stderr);
  assert.equal(JSON.parse(filtered.stdout).summary.sourceFiles, 0);
  await unlink(join(root, name));
  const unfiltered = run();
  assert.equal(unfiltered.status, 1);
  assert.match(unfiltered.stderr, /Scan limit exceeded/);
});

test('CLI combines configuration with rename review, formats and thresholds', async t => {
  const root = await mkdtemp(join(tmpdir(), 'reporelief-config-review-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const git = (...args) => {
    const result = spawnSync('git', ['-c', 'user.name=Fixture', '-c', 'user.email=test@example.org',
      '-c', 'commit.gpgsign=false', ...args], { cwd: root, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
  };
  await writeFile(join(root, 'README.md'), '# Setup usage testing\n[page](old.md)\n');
  await writeFile(join(root, 'old.md'), '# Unique page\n');
  git('init', '-q');
  git('add', '.');
  git('commit', '-qm', 'before');
  git('mv', 'old.md', 'new.md');
  git('commit', '-qm', 'rename');

  const run = (...args) => spawnSync(process.execPath, [cli, root, '--changed', 'HEAD~1', ...args], { cwd: root, encoding: 'utf8' });
  const levels = { 'ci.missing': 'off', 'license.missing': 'off', 'docs.link': 'high', 'community.contributing': 'off', 'community.changelog': 'off', 'community.security': 'off', 'community.code-of-conduct': 'off', 'community.pr-template': 'off', 'community.issue-template': 'off' };
  await writeFile(join(root, name), JSON.stringify({ severity: levels }) + '\n');
  const result = run('--format', 'json', '--fail-on', 'high');
  assert.equal(result.status, 2, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.findings.length, 1);
  assert.equal(report.findings[0].priority, 'high');
  assert.match(report.findings[0].action, /Git rename suggestion: new\.md/);
  assert.match(report.changePlan.checklist.join('\n'), /Git rename suggestion: new\.md/);

  await writeFile(join(root, 'alternate.json'), JSON.stringify({ severity: { ...levels, 'docs.link': 'off' } }) + '\n');
  const off = run('--config', 'alternate.json', '--format', 'table', '--fail-on', 'low');
  assert.equal(off.status, 0, off.stderr);
  assert.match(off.stdout, /No findings/);
  assert.doesNotMatch(off.stdout, /Git rename suggestion:/);

  await writeFile(join(root, name), JSON.stringify({ severity: levels, ignore: ['new.md'] }) + '\n');
  const hidden = run('--json');
  assert.equal(hidden.status, 0, hidden.stderr);
  assert.deepEqual(JSON.parse(hidden.stdout).changePlan.changed, []);
  assert.doesNotMatch(hidden.stdout, /Git rename suggestion:/);

  await writeFile(join(root, name), JSON.stringify({ severity: levels, ignore: ['old.md'] }) + '\n');
  const oldHidden = run('--json');
  assert.equal(oldHidden.status, 0, oldHidden.stderr);
  assert.equal(JSON.parse(oldHidden.stdout).findings.length, 0);
  assert.doesNotMatch(oldHidden.stdout, /Git rename suggestion:/);

  const missing = run('--config=');
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /--config requires a path/);
});
