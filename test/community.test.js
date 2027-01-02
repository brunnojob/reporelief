import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { analyze } from '../src/analyze.js';
import { analyze as browserAnalyze } from '../docs/analyze.js';
import { localizeReport } from '../docs/i18n.js';

const names = ['CONTRIBUTING.md', 'SECURITY.md', 'CODE_OF_CONDUCT.md'];
const ids = ['community.contributing', 'community.security', 'community.code-of-conduct'];
const findings = files => analyze(files).findings.filter(f => ids.includes(f.id));
const present = prefix => Object.fromEntries(names.map(name => [prefix + name, '# Policy']));

test('missing community documents produce independent low-priority suggestions', () => {
  const report = findings({});
  assert.deepEqual(report.map(f => f.id), ids);
  assert.ok(report.every(f => f.priority === 'low'));
  for (const [index, item] of report.entries()) assert.ok(item.evidence.some(e => e.includes(names[index])));
});

test('recognizes root and .github placements, including normalized paths', () => {
  for (const prefix of ['', '.github/', '.github\\']) assert.deepEqual(findings(present(prefix)), []);
  assert.deepEqual(findings({ 'CONTRIBUTING.md': '', '.github/SECURITY.md': '' }).map(f => f.id), [ids[2]]);
  assert.deepEqual(findings(present('docs/')).map(f => f.id), ids.slice(1));
});

test('rule settings honor root-file ignores, excluded alternatives and severity overrides', () => {
  const files = {
    '.github/CODE_OF_CONDUCT.md': '',
    '.reporeliefrc.json': JSON.stringify({
      ignore: ['CONTRIBUTING.md', '.github'],
      severity: { [ids[1]]: 'high', [ids[2]]: 'off' }
    })
  };
  assert.deepEqual(findings(files).map(f => [f.id, f.priority]), [[ids[1], 'high']]);
  assert.deepEqual(browserAnalyze(files), analyze(files));
  assert.notEqual(localizeReport(analyze(files), 'pt-BR').findings.find(f => f.id === ids[1]).action, findings(files)[0].action);
  assert.deepEqual(findings({ '.github/CODE_OF_CONDUCT.md': '', '.reporeliefrc.json': JSON.stringify({ ignore: ['.github'] }) }).map(f => f.id), ids);
});


test('CLI sees root and .github files and applies config thresholds', async t => {
  const root = await mkdtemp(join(tmpdir(), 'reporelief-community-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, '.github'));
  await writeFile(join(root, 'CONTRIBUTING.md'), '');
  await writeFile(join(root, 'CHANGELOG.md'), '');
  await writeFile(join(root, '.github/SECURITY.md'), '');
  await mkdir(join(root, 'CODE_OF_CONDUCT.md'));
  await writeFile(join(root, '.reporeliefrc.json'), JSON.stringify({
    severity: {
      [ids[2]]: 'high', 'ci.missing': 'off', 'docs.readme': 'off', 'license.missing': 'off',
      'community.pr-template': 'off', 'community.issue-template': 'off'
    }
  }) + '\n');
  const args = [fileURLToPath(new URL('../bin/reporelief.js', import.meta.url)), root, '--json', '--fail-on', 'high'];
  const result = spawnSync(process.execPath, args, { encoding: 'utf8' });
  assert.equal(result.status, 2, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).findings.map(f => [f.id, f.priority]), [[ids[2], 'high']]);
  await writeFile(join(root, '.github/CODE_OF_CONDUCT.md'), '');
  const complete = spawnSync(process.execPath, args, { encoding: 'utf8' });
  assert.equal(complete.status, 0, complete.stderr);
  assert.deepEqual(JSON.parse(complete.stdout).findings, []);
});

test('contribution and changelog files allow documented locations and case variants', () => {
  const ids = ['community.contributing', 'community.changelog'];
  const audit = files => analyze(files).findings.filter(f => ids.includes(f.id)).map(f => f.id);
  assert.deepEqual(audit({}), ids);
  for (const prefix of ['', '.github/', 'docs/', 'DOCS\\']) {
    assert.deepEqual(audit({ [prefix + 'contributing.MD']: '', [prefix + 'ChAnGeLoG.md']: '' }), []);
    assert.deepEqual(audit({ [prefix + 'contributing.MD']: '' }), [ids[1]]);
    assert.deepEqual(audit({ [prefix + 'ChAnGeLoG.md']: '' }), [ids[0]]);
  }
  assert.deepEqual(audit({ 'nested/docs/CHANGELOG.md': '', 'CHANGELOG.md/child': '' }), ids);
  assert.deepEqual(audit({
    'docs/CHANGELOG.md': '',
    '.reporeliefrc.json': JSON.stringify({ ignore: ['CONTRIBUTING.md', 'docs'] })
  }), [ids[1]]);
  assert.deepEqual(audit({ '.reporeliefrc.json': JSON.stringify({ severity: { 'community.changelog': 'off' } }) }), [ids[0]]);
  assert.deepEqual(browserAnalyze({ 'docs/changelog.md': '' }), analyze({ 'docs/changelog.md': '' }));
});

test('CLI reports each absent community guide and respects case-insensitive docs files', async t => {
  const root = await mkdtemp(join(tmpdir(), 'reporelief-community-guides-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const args = [fileURLToPath(new URL('../bin/reporelief.js', import.meta.url)), root,
    '--json', '--only', 'community.contributing,community.changelog', '--fail-on', 'low'];
  const audit = () => spawnSync(process.execPath, args, { encoding: 'utf8' });
  const initial = audit();
  assert.equal(initial.status, 2, initial.stderr);
  assert.deepEqual(JSON.parse(initial.stdout).findings.map(f => [f.id, f.priority]),
    [['community.contributing', 'low'], ['community.changelog', 'low']]);
  const localized = localizeReport(JSON.parse(initial.stdout), 'pt-BR').findings;
  assert.notEqual(localized[1].action, JSON.parse(initial.stdout).findings[1].action);
  await mkdir(join(root, 'docs'));
  await writeFile(join(root, 'docs', 'contributing.MD'), '# Contributions');
  const one = audit();
  assert.equal(one.status, 2, one.stderr);
  assert.deepEqual(JSON.parse(one.stdout).findings.map(f => f.id), ['community.changelog']);
  await writeFile(join(root, 'docs', 'CHANGELOG.md'), '# Releases');
  const complete = audit();
  assert.equal(complete.status, 0, complete.stderr);
  assert.deepEqual(JSON.parse(complete.stdout).findings, []);
});
