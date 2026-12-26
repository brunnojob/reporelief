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
