import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { analyze } from '../src/analyze.js';
import { analyze as browserAnalyze } from '../docs/analyze.js';
import { localizeReport } from '../docs/i18n.js';

const id = 'ci.npm-duplicate-deps';
const dupFindings = (files, config = {}) => analyze({ ...files, '.reporeliefrc.json': JSON.stringify(config) })
  .findings.filter(f => f.id.startsWith(id));

test('clean and malformed manifests report no duplicate dependency findings', () => {
  for (const manifest of [
    '{}',
    JSON.stringify({ dependencies: { express: '^4.18.0' }, devDependencies: { vitest: '^2.0.0' }, peerDependencies: { react: '^18.0.0' } }),
    JSON.stringify({ dependencies: [], devDependencies: null }),
    '{ invalid json',
  ]) {
    assert.deepEqual(dupFindings({ 'package.json': manifest }), [], manifest);
  }
});

test('overlapping packages across dependency sections are reported with evidence and locations', () => {
  const pkgJson = JSON.stringify({
    name: 'demo',
    scripts: { lodash: 'echo hi' },
    dependencies: {
      lodash: '^4.17.21',
      react: '^18.3.1',
    },
    devDependencies: {
      lodash: '^4.17.21',
      typescript: '^5.6.0',
    },
    peerDependencies: {
      react: '^18.3.1',
      typescript: '^5.6.0',
    },
  }, null, 2) + '\n';

  const files = { 'package.json': pkgJson };
  const report = analyze(files, [], undefined, undefined, undefined, { includeLocations: true });
  const [finding, ...rest] = report.findings.filter(f => f.id.startsWith(id));
  assert.deepEqual(rest, []);
  assert.equal(finding.id, `${id}:package.json`);
  assert.equal(finding.priority, 'medium');
  assert.deepEqual(finding.evidence, [
    'package.json: lodash (dependencies, devDependencies)',
  ]);
  assert.deepEqual(finding.locations, [
    { path: 'package.json', line: 7 },
  ]);
  assert.deepEqual(browserAnalyze(files), analyze(files));

  const pt = localizeReport(report, 'pt-BR').findings.find(f => f.id === finding.id);
  assert.notEqual(pt.title, finding.title);
  assert.notEqual(pt.action, finding.action);
});

test('monorepo packages honor ignore and severity config overrides', () => {
  const files = {
    'packages/app/package.json': JSON.stringify({
      dependencies: { zod: '^3.23.0' },
      devDependencies: { zod: '^3.23.0' },
    }),
    'examples/fixture/package.json': JSON.stringify({
      dependencies: { a: '1.0.0' },
      devDependencies: { a: '1.0.0' },
    }),
    '.reporeliefrc.json': JSON.stringify({
      ignore: ['examples/**'],
      severity: { [id]: 'high' },
    }),
  };
  const [finding] = analyze(files).findings.filter(f => f.id.startsWith(id));
  assert.equal(finding.id, `${id}:packages/app/package.json`);
  assert.equal(finding.priority, 'high');
  assert.deepEqual(dupFindings(files, { ignore: ['examples/**'], severity: { [id]: 'off' } }), []);
});

test('CLI includes duplicate dependency declarations in JSON output', async t => {
  const root = await mkdtemp(join(tmpdir(), 'reporelief-dup-deps-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(join(root, 'package.json'), JSON.stringify({
    name: 'cli-test',
    dependencies: { chalk: '^5.0.0' },
    devDependencies: { chalk: '^5.0.0' },
  }, null, 2) + '\n');
  await writeFile(join(root, '.reporeliefrc.json'), JSON.stringify({
    severity: {
      'docs.readme': 'off', 'ci.missing': 'off', 'ci.npm-test': 'off', 'ci.npm-lint': 'off',
      'ci.npm-build': 'off', 'ci.node-version': 'off', 'license.missing': 'off',
      'community.contributing': 'off', 'community.changelog': 'off', 'community.security': 'off', 'community.code-of-conduct': 'off',
      'community.pr-template': 'off', 'community.issue-template': 'off',
    },
  }) + '\n');
  const result = spawnSync(process.execPath, [fileURLToPath(new URL('../bin/reporelief.js', import.meta.url)), root, '--json'], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).findings.map(f => f.id), [`${id}:package.json`]);
});
