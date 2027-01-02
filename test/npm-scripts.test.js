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

const manifest = scripts => JSON.stringify({ name: 'sample', scripts });
const findings = files => analyze(files).findings.filter(finding => finding.id.startsWith('ci.npm-'));
const complete = { test: 'node --test', lint: 'eslint .', build: 'tsc' };

test('complete package manifests do not add npm script findings or execute commands', () => {
  assert.deepEqual(findings({ 'package.json': manifest({ ...complete, test: 'node -e "process.exit(13)"' }) }), []);
});

test('missing test scripts and optional lint and build scripts have distinct priorities', () => {
  const missing = findings({ 'package.json': manifest({}) });
  assert.deepEqual(missing.map(({ id, priority }) => [id, priority]), [
    ['ci.npm-test:package.json', 'medium'],
    ['ci.npm-lint:package.json', 'low'],
    ['ci.npm-build:package.json', 'low']
  ]);
  assert.ok(missing.every(item => item.evidence.includes('package.json')));
  assert.deepEqual(findings({ 'package.json': manifest({ test: 'node --test', build: 'tsc' }) }).map(item => item.id), ['ci.npm-lint:package.json']);
});

test('default npm init test placeholders are detected without matching custom commands', () => {
  for (const placeholder of ['echo "Error: no test specified" && exit 1', "  echo 'Error: no test specified'  ", 'echo Error: no test specified']) {
    const [item, ...others] = findings({ 'package.json': manifest({ ...complete, test: placeholder }) });
    assert.equal(item.id, 'ci.npm-test:package.json');
    assert.ok(item.evidence.includes('Default npm test placeholder'));
    assert.deepEqual(others, []);
  }
  assert.deepEqual(findings({ 'package.json': manifest({ ...complete, test: 'node --test && echo "Error: no test specified"' }) }), []);
});

test('missing, blank and non-string script values are not runnable scripts', () => {
  for (const scripts of [undefined, null, [], 'test']) assert.equal(findings({ 'package.json': manifest(scripts) }).length, 3);
  assert.equal(findings({ 'package.json': manifest({ ...complete, test: '  ' }) })[0].id, 'ci.npm-test:package.json');
  assert.equal(findings({ 'package.json': manifest({ ...complete, test: 42 }) })[0].id, 'ci.npm-test:package.json');
  for (const text of ['{', 'null', '[]', 'true', '"x"']) assert.deepEqual(findings({ 'package.json': text }), []);
  assert.deepEqual(findings({ 'README.md': '# No Node project', 'not-package.json': '{}' }), []);
});

test('monorepo findings retain package paths, obey ignore rules and share browser parity', () => {
  const files = { 'packages\\one\\package.json': manifest({ lint: 'eslint .' }), 'packages/two/package.json': manifest({ ...complete, test: ' ' }), 'fixture/package.json': '{}', '.reporeliefrc.json': JSON.stringify({ ignore: ['fixture'], severity: { 'ci.npm-test': 'high', 'ci.npm-build': 'off' } }) };
  assert.deepEqual(findings(files).map(({ id, priority }) => [id, priority]), [['ci.npm-test:packages/one/package.json', 'high'], ['ci.npm-test:packages/two/package.json', 'high']]);
  assert.deepEqual(browserAnalyze(files), analyze(files));
  const pt = localizeReport(analyze(files), 'pt-BR');
  const translated = pt.findings.find(item => item.id === 'ci.npm-test:packages/one/package.json');
  assert.notEqual(translated.title, findings(files)[0].title);
  assert.notEqual(translated.action, findings(files)[0].action);
  assert.ok(translated.evidence.includes('packages/one/package.json'));
});

test('CLI includes npm findings in JSON and --fail-on without executing scripts', async () => {
  const root = await mkdtemp(join(tmpdir(), 'reporelief-npm-'));
  try {
    await writeFile(join(root, 'package.json'), manifest({ test: 'echo "Error: no test specified" && exit 1', build: 'tsc' }) + '\n');
    await writeFile(join(root, '.reporeliefrc.json'), JSON.stringify({ severity: { 'docs.readme': 'off', 'ci.missing': 'off', 'license.missing': 'off', 'community.contributing': 'off', 'community.changelog': 'off', 'community.security': 'off', 'community.code-of-conduct': 'off', 'community.pr-template': 'off', 'community.issue-template': 'off', 'ci.node-version': 'off' } }) + '\n');
    const result = spawnSync(process.execPath, [fileURLToPath(new URL('../bin/reporelief.js', import.meta.url)), root, '--json', '--fail-on', 'medium'], { encoding: 'utf8' });
    assert.equal(result.status, 2, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout).findings.map(item => item.id), ['ci.npm-test:package.json', 'ci.npm-lint:package.json']);
  } finally { await rm(root, { recursive: true, force: true }); }
});
