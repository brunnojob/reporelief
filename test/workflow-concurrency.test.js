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

const id = 'ci.workflow-concurrency';
const path = '.github/workflows/ci.yml';
const cli = fileURLToPath(new URL('../bin/reporelief.js', import.meta.url));
const found = (files, options = {}) =>
  analyze(files, [], Object.keys(files), undefined, undefined, options).findings
    .filter(finding => finding.id.split(':', 1)[0] === id);

test('reports pull_request workflows missing concurrency across YAML trigger syntaxes', () => {
  const cases = [
    ['scalar', 'name: CI\non: pull_request\njobs:\n  test:\n    runs-on: ubuntu-latest\n', 2],
    ['quoted scalar', '"on": \'pull_request\' # trigger\njobs:\n  test:\n    runs-on: ubuntu-latest\n', 1],
    ['flow list', 'name: CI\non: [push, pull_request]\njobs:\n  test:\n    runs-on: ubuntu-latest\n', 2],
    ['multiline flow list', 'on: [\n  push,\n  "pull_request"\n]\njobs:\n  test:\n    runs-on: ubuntu-latest\n', 3],
    ['flow map', 'on: { push: { branches: [main] }, pull_request: {} }\njobs:\n  test:\n    runs-on: ubuntu-latest\n', 1],
    ['block list', 'on:\n  - push\n  - pull_request\njobs:\n  test:\n    runs-on: ubuntu-latest\n', 3],
    ['block map', 'on:\n  push:\n    branches: [main]\n  pull_request:\n    types: [opened, synchronize]\njobs:\n  test:\n    runs-on: ubuntu-latest\n', 4]
  ];
  for (const [label, text, expectedLine] of cases) {
    const files = { [path]: text };
    const [finding, ...rest] = found(files, { includeLocations: true });
    assert.deepEqual(rest, [], label);
    assert.equal(finding.id, `${id}:${path}`, label);
    assert.equal(finding.priority, 'low', label);
    assert.deepEqual(finding.evidence, [`${path}:${expectedLine}: pull_request trigger has no concurrency group`], label);
    assert.deepEqual(finding.locations, [{ path, line: expectedLine }], label);
    assert.deepEqual(browserAnalyze(files), analyze(files), label);
  }
});

test('workflows with top-level or per-job concurrency and non-PR workflows are quiet', () => {
  const quiet = [
    'on:\n  push:\n    branches: [main]\n  workflow_dispatch:\njobs:\n  deploy:\n    runs-on: ubuntu-latest\n',
    'on:\n  pull_request_review:\n    types: [submitted]\njobs:\n  check:\n    runs-on: ubuntu-latest\n',
    'on: [push, pull_request]\nconcurrency:\n  group: ${{ github.workflow }}-${{ github.ref }}\n  cancel-in-progress: true\njobs:\n  test:\n    runs-on: ubuntu-latest\n',
    'on: pull_request\nconcurrency: ci-${{ github.ref }}\njobs:\n  test:\n    runs-on: ubuntu-latest\n',
    'on: pull_request\njobs:\n  lint:\n    runs-on: ubuntu-latest\n    concurrency:\n      group: lint-${{ github.ref }}\n      cancel-in-progress: true\n  test:\n    runs-on: ubuntu-latest\n    concurrency: test-${{ github.ref }}\n'
  ];
  for (const text of quiet) {
    assert.deepEqual(found({ [path]: text }), [], text);
  }

  // Only one of two jobs sets concurrency, so the workflow is still flagged.
  const partialJobs = `on: pull_request
jobs:
  lint:
    runs-on: ubuntu-latest
    concurrency: lint-\${{ github.ref }}
  test:
    runs-on: ubuntu-latest
`;
  assert.equal(found({ [path]: partialJobs }).length, 1);
});

test('comments, multiline run scripts and non-workflow paths are not misread', () => {
  const commentedConcurrency = `on: pull_request
# concurrency:
#   group: ignored
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - run: |
          concurrency:
            group: inside-script
`;
  assert.equal(found({ '.github/workflows/check.yaml': commentedConcurrency }).length, 1);

  const scriptMentioningPR = `on: push
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - run: |
          on: pull_request
`;
  assert.deepEqual(found({ [path]: scriptMentioningPR }), []);

  const prWorkflow = 'on: pull_request\njobs:\n  test:\n    runs-on: ubuntu-latest\n';
  for (const other of ['docs/ci.yml', '.github/dependabot.yml', '.github/workflows/nested/ci.yml', '.github/workflows/README.md']) {
    assert.deepEqual(found({ [other]: prWorkflow }), [], other);
  }
});

test('config ignore, severity overrides and pt-BR localization work', () => {
  const text = 'on:\n  pull_request:\njobs:\n  test:\n    runs-on: ubuntu-latest\n';
  const cfg = obj => ({ '.reporeliefrc.json': JSON.stringify(obj) });
  assert.deepEqual(found({ [path]: text, ...cfg({ ignore: ['.github/workflows/ci.yml'] }) }), []);
  assert.deepEqual(found({ [path]: text, ...cfg({ severity: { [id]: 'off' } }) }), []);
  assert.equal(found({ [path]: text, ...cfg({ severity: { [id]: 'medium' } }) })[0].priority, 'medium');

  const report = analyze({ [path]: text });
  const finding = report.findings.find(f => f.id === `${id}:${path}`);
  const translated = localizeReport(report, 'pt-BR').findings.find(f => f.id === `${id}:${path}`);
  assert.notEqual(translated.title, finding.title);
  assert.notEqual(translated.action, finding.action);
  assert.notEqual(translated.evidence[0], finding.evidence[0]);
});

test('CLI reports workflow concurrency in JSON and SARIF and respects --only-changed', async t => {
  const root = await mkdtemp(join(tmpdir(), 'reporelief-wf-concurrency-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, '.github', 'workflows'), { recursive: true });
  await mkdir(join(root, 'src'), { recursive: true });
  await writeFile(join(root, '.github', 'workflows', 'ci.yml'), 'name: CI\non:\n  push:\n  pull_request:\njobs:\n  test:\n    runs-on: ubuntu-latest\n');
  await writeFile(join(root, 'src', 'app.js'), 'export const ok = true;\n');

  const jsonRun = spawnSync(process.execPath, [cli, root, '--only', id, '--json'], { encoding: 'utf8' });
  assert.equal(jsonRun.status, 0, jsonRun.stderr);
  const jsonReport = JSON.parse(jsonRun.stdout);
  assert.equal(jsonReport.findings.length, 1);
  assert.equal(jsonReport.findings[0].id, `${id}:${path}`);
  assert.equal(jsonReport.findings[0].priority, 'low');

  const sarifRun = spawnSync(process.execPath, [cli, root, '--only', id, '--format', 'sarif'], { encoding: 'utf8' });
  assert.equal(sarifRun.status, 0, sarifRun.stderr);
  const sarif = JSON.parse(sarifRun.stdout);
  const loc = sarif.runs[0].results[0].locations[0].physicalLocation;
  assert.equal(loc.artifactLocation.uri, path);
  assert.equal(loc.region.startLine, 4);

  // In --only-changed mode, modifying an unrelated source file does not report the unchanged workflow.
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' });
  git('init', '-b', 'main');
  git('config', 'user.email', 'test@example.com');
  git('config', 'user.name', 'Test');
  git('add', '.');
  git('commit', '-m', 'init');
  await writeFile(join(root, 'src', 'app.js'), 'export const ok = false;\n');

  const changedUnrelated = spawnSync(process.execPath, [cli, root, '--only-changed', '--only', id, '--json'], { encoding: 'utf8' });
  assert.equal(changedUnrelated.status, 0, changedUnrelated.stderr);
  assert.deepEqual(JSON.parse(changedUnrelated.stdout).findings, []);

  // Modifying the workflow itself reports the finding in --only-changed mode.
  await writeFile(join(root, '.github', 'workflows', 'ci.yml'), 'name: CI\non:\n  pull_request:\njobs:\n  test:\n    runs-on: ubuntu-latest\n');
  const changedWorkflow = spawnSync(process.execPath, [cli, root, '--only-changed', '--only', id, '--json'], { encoding: 'utf8' });
  assert.equal(changedWorkflow.status, 0, changedWorkflow.stderr);
  assert.deepEqual(JSON.parse(changedWorkflow.stdout).findings.map(f => f.id), [`${id}:${path}`]);
});
