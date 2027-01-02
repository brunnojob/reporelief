import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyze } from '../src/analyze.js';
import { parseConfig } from '../src/config.js';
import { toSarif } from '../src/sarif.js';

const cli = fileURLToPath(new URL('../bin/reporelief.js', import.meta.url));
const readme = 'Setup, testing and usage\n';
const ready = {
  'README.md': readme, LICENSE: '',
  'CONTRIBUTING.md': '', 'CHANGELOG.md': '', 'SECURITY.md': '', 'CODE_OF_CONDUCT.md': '',
  'PULL_REQUEST_TEMPLATE.md': '## Summary\n', 'ISSUE_TEMPLATE.md': '## Bug\n',
  '.github/workflows/ci.yml': ''
};
const scan = (files, config = parseConfig()) =>
  analyze(files, [], Object.keys(files), new Map(), config, { includeLocations: true });
const run = report => toSarif(report).runs[0];
const loc = result => result.locations?.[0].physicalLocation;

test('SARIF retains finding families and reports precise and file-only locations without guessing', () => {
  const source = 'src/a:7: #%.js';
  const linkSource = 'docs/a:9: page.md';
  const files = { ...ready,
    [source]: '// TODO\n\n// FIXME',
    'src/other.js': '',
    [linkSource]: '# Title\n[broken](missing.md)',
    'nested/package.json': JSON.stringify({ scripts: {} })
  };
  const located = scan(files);
  const plain = analyze(files);
  assert.deepEqual(located.findings.map(({ locations, ...finding }) => finding), plain.findings);
  assert.ok(plain.findings.every(finding => !('locations' in finding)));
  const { tool, results } = run(located);
  const rules = tool.driver.rules;
  assert.equal(tool.driver.name, 'RepoRelief');
  assert.equal(new Set(rules.map(rule => rule.id)).size, rules.length);
  for (const result of results) {
    assert.equal(rules[result.ruleIndex].id, result.ruleId);
    assert.match(result.level, /^(error|warning|note)$/);
    assert.ok(result.message.text);
  }

  const link = results.find(result => result.ruleId === 'docs.link');
  assert.deepEqual(loc(link), {
    artifactLocation: { uri: 'docs/a%3A9%3A%20page.md' },
    region: { startLine: 2 }
  });
  const debt = results.filter(result => result.ruleId === 'debt');
  assert.deepEqual(debt.map(result => loc(result)), [1, 3].map(line => ({
    artifactLocation: { uri: 'src/a%3A7%3A%20%23%25.js' }, region: { startLine: line }
  })));
  assert.ok(debt.every(result => result.level === 'note'));
  assert.deepEqual(results.filter(result => result.ruleId === 'tests.mapping').map(result => loc(result)), [
    { artifactLocation: { uri: 'src/a%3A7%3A%20%23%25.js' } },
    { artifactLocation: { uri: 'src/other.js' } }
  ]);
  assert.deepEqual(loc(results.find(result => result.ruleId === 'ci.npm-test')), {
    artifactLocation: { uri: 'nested/package.json' }
  });
});

test('repository-wide recommendations remain locationless and configured severity/ignore rules apply', () => {
  const config = parseConfig(JSON.stringify({ severity: { 'docs.readme': 'high', 'ci.missing': 'off', debt: 'high' }, ignore: ['ignored.js'] }));
  const { results } = run(scan({ 'src/main.js': '// TODO', 'ignored.js': '// TODO' }, config));
  const missing = results.find(result => result.ruleId === 'docs.readme');
  assert.equal(missing.level, 'error');
  assert.ok(!('locations' in missing));
  assert.ok(!results.some(result => result.ruleId === 'ci.missing'));
  assert.deepEqual(results.filter(result => result.ruleId === 'debt').map(result => [result.level, loc(result)]), [
    ['error', { artifactLocation: { uri: 'src/main.js' }, region: { startLine: 1 } }]
  ]);
  assert.deepEqual(run(scan(ready)).results, []);
});

test('CLI emits SARIF, preserves exit thresholds, output handling and format conflicts', async t => {
  const root = await mkdtemp(join(tmpdir(), 'reporelief-private-checkout-sentinel-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, '.github/workflows'), { recursive: true });
  await mkdir(join(root, 'src'));
  for (const [name, content] of Object.entries(ready)) await writeFile(join(root, name), content);
  const flags = [root, '--format', 'sarif'];
  const exec = (...args) => spawnSync(process.execPath, [cli, ...flags, ...args], { encoding: 'utf8' });
  const empty = JSON.parse(execFileSync(process.execPath, [cli, ...flags], { encoding: 'utf8' }));
  assert.equal(empty.version, '2.1.0');
  assert.deepEqual(empty.runs[0].results, []);
  await writeFile(join(root, 'src', 'a #.js'), '// TODO\n');
  const failed = exec('--fail-on', 'medium');
  assert.equal(failed.status, 2, failed.stderr);
  const report = JSON.parse(failed.stdout);
  assert.equal(report.runs[0].results.find(result => result.ruleId === 'debt').locations[0].physicalLocation.artifactLocation.uri, 'src/a%20%23.js');
  assert.ok(!('originalUriBaseIds' in report.runs[0]));
  assert.ok(!failed.stdout.includes('reporelief-private-checkout-sentinel-'));
  assert.equal(exec('--fail-on', 'high').status, 0);
  const destination = join(root, 'out', 'report.sarif');
  const saved = exec('--output', destination);
  assert.equal(saved.status, 0, saved.stderr);
  assert.equal(saved.stdout, '');
  assert.deepEqual(JSON.parse(await readFile(destination, 'utf8')), report);
  assert.equal(exec('--output', destination).status, 1);
  assert.equal(exec('--json').status, 1);
  assert.equal(exec('--init-checklist').status, 1);
});

test('literal backslash filenames use exact artifact URIs and normalized collisions remain locationless', { skip: process.platform === 'win32' }, async t => {
  const root = await mkdtemp(join(tmpdir(), 'reporelief-sarif-paths-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'src'));
  const literal = 'src/literal\\slash.js';
  await writeFile(join(root, literal), '// TODO');
  const execute = (...args) => JSON.parse(execFileSync(process.execPath, [cli, root, ...args], { encoding: 'utf8' }));
  const debt = () => execute('--format', 'sarif').runs[0].results.filter(result => result.ruleId === 'debt');
  assert.deepEqual(debt().map(result => loc(result)), [{
    artifactLocation: { uri: 'src/literal%5Cslash.js' }, region: { startLine: 1 }
  }]);
  // The pre-existing JSON path-normalization contract remains unchanged.
  assert.equal(execute('--json').findings.find(finding => finding.id.startsWith('debt:')).id, 'debt:src/literal/slash.js');

  await mkdir(join(root, 'src/literal'));
  await writeFile(join(root, 'src/literal/slash.js'), '\n// TODO');
  const ambiguous = debt();
  assert.equal(ambiguous.length, 2);
  assert.ok(ambiguous.every(result => !('locations' in result)));
});
