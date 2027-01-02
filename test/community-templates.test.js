import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { analyze } from '../src/analyze.js';
import { analyze as browserAnalyze } from '../docs/analyze.js';
import { localizeReport } from '../docs/i18n.js';

const pr = 'community.pr-template';
const issue = 'community.issue-template';
const broken = 'community.broken-template';
const found = files => analyze(files).findings.filter(f => f.id === pr || f.id === issue).map(f => f.id);
const brokenFindings = (files, options = {}) =>
  analyze(files, [], Object.keys(files), undefined, undefined, options).findings
    .filter(f => f.id.startsWith(`${broken}:`));

test('a repository without templates gets one low suggestion for each', () => {
  const report = analyze({}).findings.filter(f => f.id === pr || f.id === issue);
  assert.deepEqual(report.map(f => f.id), [pr, issue]);
  assert.ok(report.every(f => f.priority === 'low'));
  assert.ok(report[0].evidence.some(e => e.includes('PULL_REQUEST_TEMPLATE.md')));
  assert.ok(report[1].evidence.some(e => e.includes('.github/ISSUE_TEMPLATE/')));
});

test('a pull request template is found where GitHub reads it, in any letter case', () => {
  for (const path of [
    'PULL_REQUEST_TEMPLATE.md',
    'docs/PULL_REQUEST_TEMPLATE.md',
    '.github/PULL_REQUEST_TEMPLATE.md',
    '.github/pull_request_template.md',
    '.github/PULL_REQUEST_TEMPLATE/feature.md',
    'docs/pull_request_template/bugfix.md'
  ]) assert.deepEqual(found({ [path]: '## Checks' }), [issue], path);
  for (const path of [
    'src/PULL_REQUEST_TEMPLATE.md',
    '.github/workflows/PULL_REQUEST_TEMPLATE.md',
    '.github/PULL_REQUEST_TEMPLATE.txt',
    '.github/PULL_REQUEST_TEMPLATE/notes.txt',
    '.github/PULL_REQUEST_TEMPLATE/nested/feature.md'
  ]) assert.deepEqual(found({ [path]: '## Checks' }), [pr, issue], path);
});

test('an issue template counts in .github/ISSUE_TEMPLATE/ or as the legacy single file', () => {
  for (const path of [
    '.github/ISSUE_TEMPLATE/bug_report.md',
    '.github/ISSUE_TEMPLATE/bug.yml',
    '.github/issue_template/feature.yaml',
    'ISSUE_TEMPLATE.md',
    'docs/ISSUE_TEMPLATE.md',
    '.github/issue_template.md'
  ]) assert.deepEqual(found({ [path]: 'name: Bug' }), [pr], path);
  for (const path of [
    '.github/ISSUE_TEMPLATE/config.yml',
    '.github/ISSUE_TEMPLATE/config.yaml',
    'ISSUE_TEMPLATE/bug.md',
    'docs/ISSUE_TEMPLATE/bug.md',
    'src/ISSUE_TEMPLATE.md',
    '.github/ISSUE_TEMPLATE/notes.txt',
    '.github/ISSUE_TEMPLATE/forms/bug.yml'
  ]) assert.deepEqual(found({ [path]: 'blank_issues_enabled: false' }), [pr, issue], path);
});

test('backslash paths are normalized, and ignores and severity overrides apply', () => {
  assert.deepEqual(found({ '.github\\PULL_REQUEST_TEMPLATE.md': '', '.github\\ISSUE_TEMPLATE\\bug.md': '' }), []);
  const files = {
    '.github/PULL_REQUEST_TEMPLATE.md': '',
    '.github/ISSUE_TEMPLATE/bug.md': '',
    '.reporeliefrc.json': JSON.stringify({ ignore: ['.github'], severity: { [pr]: 'medium', [issue]: 'off' } })
  };
  assert.deepEqual(analyze(files).findings.filter(f => f.id === pr || f.id === issue).map(f => [f.id, f.priority]),
    [[pr, 'medium']]);
  assert.deepEqual(browserAnalyze(files), analyze(files));
});

test('the suggestions are translated for the pt-BR report', () => {
  const english = analyze({}).findings.filter(f => f.id === pr || f.id === issue);
  const portuguese = localizeReport(analyze({}), 'pt-BR').findings.filter(f => f.id === pr || f.id === issue);
  assert.equal(portuguese.length, 2);
  for (const [index, finding] of portuguese.entries()) {
    assert.notEqual(finding.title, english[index].title);
    assert.notEqual(finding.action, english[index].action);
    assert.notDeepEqual(finding.evidence, english[index].evidence);
  }
});

test('CLI finds templates in folders on disk', async t => {
  const root = await mkdtemp(join(tmpdir(), 'reporelief-templates-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const cli = [fileURLToPath(new URL('../bin/reporelief.js', import.meta.url)), root, '--json'];
  const ids = () => JSON.parse(spawnSync(process.execPath, cli, { encoding: 'utf8' }).stdout).findings
    .map(f => f.id).filter(id => id === pr || id === issue);
  await mkdir(join(root, '.github/ISSUE_TEMPLATE'), { recursive: true });
  await writeFile(join(root, '.github/ISSUE_TEMPLATE/config.yml'), 'blank_issues_enabled: false\n');
  assert.deepEqual(ids(), [pr, issue]);
  await writeFile(join(root, '.github/ISSUE_TEMPLATE/bug.yml'), 'name: Bug\n');
  await mkdir(join(root, '.github/PULL_REQUEST_TEMPLATE'));
  await writeFile(join(root, '.github/PULL_REQUEST_TEMPLATE/feature.md'), '## Checks\n');
  assert.deepEqual(ids(), []);
});

test('valid PR templates, Markdown issue templates, YAML issue forms and config.yml report no broken template', () => {
  const files = {
    '.github/PULL_REQUEST_TEMPLATE.md': '## Summary\n- [ ] Tests pass\n',
    'ISSUE_TEMPLATE.md': '## Steps to reproduce\n',
    '.github/ISSUE_TEMPLATE/bug_report.md': '---\nname: Bug report\nabout: Report a bug\nlabels: bug\n---\n## Steps\n',
    '.github/ISSUE_TEMPLATE/feature.yaml': 'name: Feature request\ndescription: >\n  Suggest an idea\nbody:\n  - type: textarea\n    id: details\n',
    '.github/ISSUE_TEMPLATE/config.yml': 'blank_issues_enabled: false\n'
  };
  assert.deepEqual(brokenFindings(files), []);
  assert.deepEqual(browserAnalyze(files), analyze(files));
});

test('detects empty templates, broken Markdown frontmatter, incomplete YAML forms and invalid config.yml', () => {
  const files = {
    '.github/PULL_REQUEST_TEMPLATE.md': '   \n\t\n',
    '.github/ISSUE_TEMPLATE/empty.md': '',
    '.github/ISSUE_TEMPLATE/no_fm.md': '# Bug report\nNo frontmatter here\n',
    '.github/ISSUE_TEMPLATE/unclosed.md': '---\nname: Bug\nabout: Broken\n',
    '.github/ISSUE_TEMPLATE/missing_about.md': '---\nname: "Bug"\nabout: ""\n---\nDetails\n',
    '.github/ISSUE_TEMPLATE/form.yml': 'name: Bug\ndescription: ""\nbody: []\n',
    '.github/ISSUE_TEMPLATE/config.yml': '# only comments\n'
  };
  const report = analyze(files, [], Object.keys(files), undefined, undefined, { includeLocations: true });
  const findings = report.findings.filter(f => f.id.startsWith(`${broken}:`));
  assert.deepEqual(findings.map(f => [f.id, f.priority, f.evidence[0], f.locations]), [
    [`${broken}:.github/ISSUE_TEMPLATE/config.yml`, 'low', '.github/ISSUE_TEMPLATE/config.yml:1: config missing blank_issues_enabled or contact_links', [{ path: '.github/ISSUE_TEMPLATE/config.yml', line: 1 }]],
    [`${broken}:.github/ISSUE_TEMPLATE/empty.md`, 'low', '.github/ISSUE_TEMPLATE/empty.md: template file is empty', [{ path: '.github/ISSUE_TEMPLATE/empty.md' }]],
    [`${broken}:.github/ISSUE_TEMPLATE/form.yml`, 'low', '.github/ISSUE_TEMPLATE/form.yml:1: issue form missing description, body', [{ path: '.github/ISSUE_TEMPLATE/form.yml', line: 1 }]],
    [`${broken}:.github/ISSUE_TEMPLATE/missing_about.md`, 'low', '.github/ISSUE_TEMPLATE/missing_about.md:1: frontmatter missing about', [{ path: '.github/ISSUE_TEMPLATE/missing_about.md', line: 1 }]],
    [`${broken}:.github/ISSUE_TEMPLATE/no_fm.md`, 'low', '.github/ISSUE_TEMPLATE/no_fm.md:1: missing YAML frontmatter (name and about)', [{ path: '.github/ISSUE_TEMPLATE/no_fm.md', line: 1 }]],
    [`${broken}:.github/ISSUE_TEMPLATE/unclosed.md`, 'low', '.github/ISSUE_TEMPLATE/unclosed.md:1: unclosed YAML frontmatter', [{ path: '.github/ISSUE_TEMPLATE/unclosed.md', line: 1 }]],
    [`${broken}:.github/PULL_REQUEST_TEMPLATE.md`, 'low', '.github/PULL_REQUEST_TEMPLATE.md: template file is empty', [{ path: '.github/PULL_REQUEST_TEMPLATE.md' }]]
  ]);
  assert.deepEqual(browserAnalyze(files), analyze(files));

  const pt = localizeReport(report, 'pt-BR').findings.filter(f => f.id.startsWith(`${broken}:`));
  for (let i = 0; i < findings.length; i++) {
    assert.notEqual(pt[i].title, findings[i].title);
    assert.notEqual(pt[i].action, findings[i].action);
    assert.notEqual(pt[i].evidence[0], findings[i].evidence[0]);
  }
});

test('broken template check honors ignore, severity overrides, CLI SARIF and --only-changed', async t => {
  const files = {
    '.github/ISSUE_TEMPLATE/bug.md': '# Missing frontmatter\n',
    '.reporeliefrc.json': JSON.stringify({ severity: { [broken]: 'medium' } })
  };
  assert.equal(brokenFindings(files)[0].priority, 'medium');
  assert.deepEqual(brokenFindings({ ...files, '.reporeliefrc.json': JSON.stringify({ severity: { [broken]: 'off' } }) }), []);
  assert.deepEqual(brokenFindings({ ...files, '.reporeliefrc.json': JSON.stringify({ ignore: ['.github/ISSUE_TEMPLATE/**'] }) }), []);

  const root = await mkdtemp(join(tmpdir(), 'reporelief-broken-tpl-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, '.github', 'ISSUE_TEMPLATE'), { recursive: true });
  await mkdir(join(root, 'src'), { recursive: true });
  await writeFile(join(root, '.github', 'ISSUE_TEMPLATE', 'bug.md'), '---\nname: Bug\n---\nBody\n');
  await writeFile(join(root, 'src', 'index.js'), 'export const v = 1;\n');

  const cliPath = fileURLToPath(new URL('../bin/reporelief.js', import.meta.url));
  const sarifRun = spawnSync(process.execPath, [cliPath, root, '--only', broken, '--format', 'sarif'], { encoding: 'utf8' });
  assert.equal(sarifRun.status, 0, sarifRun.stderr);
  const sarif = JSON.parse(sarifRun.stdout);
  assert.equal(sarif.runs[0].results.length, 1);
  assert.equal(sarif.runs[0].results[0].locations[0].physicalLocation.artifactLocation.uri, '.github/ISSUE_TEMPLATE/bug.md');

  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' });
  git('init', '-b', 'main');
  git('config', 'user.email', 'test@example.com');
  git('config', 'user.name', 'Test');
  git('add', '.');
  git('commit', '-m', 'init');
  await writeFile(join(root, 'src', 'index.js'), 'export const v = 2;\n');

  const unchanged = spawnSync(process.execPath, [cliPath, root, '--only-changed', '--only', broken, '--json'], { encoding: 'utf8' });
  assert.equal(unchanged.status, 0, unchanged.stderr);
  assert.deepEqual(JSON.parse(unchanged.stdout).findings, []);

  await writeFile(join(root, '.github', 'ISSUE_TEMPLATE', 'bug.md'), '---\nname: Bug\n---\nUpdated\n');
  const changed = spawnSync(process.execPath, [cliPath, root, '--only-changed', '--only', broken, '--json'], { encoding: 'utf8' });
  assert.equal(changed.status, 0, changed.stderr);
  assert.deepEqual(JSON.parse(changed.stdout).findings.map(f => f.id), [`${broken}:.github/ISSUE_TEMPLATE/bug.md`]);
});

test('indented YAML root keys count, while nested keys do not', () => {
  const path = '.github/ISSUE_TEMPLATE/bug.yml';
  const form = '# issue form\n---\n  name: Bug\n  description: Report a bug\n  body:\n    - type: markdown\n      attributes:\n        value: Thanks\n';
  assert.deepEqual(brokenFindings({ [path]: form }), []);
  const nested = form.replace('  description: Report a bug', '  metadata:\n    description: Report a bug');
  assert.match(brokenFindings({ [path]: nested })[0].evidence[0], /missing description$/);
});
