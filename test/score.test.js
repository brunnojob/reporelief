import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { findingCounts, healthScore, scoreSummary, summaryLine } from '../src/score.js';

const cli = fileURLToPath(new URL('../bin/reporelief.js', import.meta.url));
const fixture = fileURLToPath(new URL('../examples/neglected-repo', import.meta.url));
const run = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
const finding = (id, priority) => ({ id, priority });

test('each priority costs its points and one rule family has a limit', () => {
  assert.deepEqual(healthScore([]), { value: 100, grade: 'A', deductions: [] });
  assert.equal(scoreSummary(healthScore([])), 'Health score: 100/100 (A)');

  const score = healthScore([
    finding('ci.missing', 'high'),
    finding('docs.link:a.md:1:b.md', 'medium'),
    finding('docs.link:a.md:2:c.md', 'medium'),
    finding('license.missing', 'medium'),
    finding('debt:src/a.js', 'low')
  ]);
  assert.deepEqual(score, { value: 69, grade: 'D', deductions: [
    { rule: 'ci.missing', points: 15 },
    { rule: 'docs.link', points: 10 },
    { rule: 'license.missing', points: 5 },
    { rule: 'debt', points: 1 }
  ] });
  assert.equal(scoreSummary(score), 'Health score: 69/100 (D). Points lost: ci.missing -15, docs.link -10, license.missing -5, debt -1');

  const markers = Array.from({ length: 50 }, (_, i) => finding(`debt:src/${i}.js`, 'low'));
  assert.equal(healthScore(markers).value, 80);
});

test('grades change at their limits and the score never drops below zero', () => {
  const lose = points => healthScore(Array.from({ length: points }, (_, i) => finding(`rule${i}`, 'low')));
  for (const [points, grade] of [[10, 'A'], [11, 'B'], [20, 'B'], [21, 'C'], [30, 'C'], [31, 'D'], [40, 'D'], [41, 'F']]) {
    assert.equal(lose(points).grade, grade, String(points));
  }
  assert.equal(lose(101).value, 0);
  assert.equal(lose(101).grade, 'F');
});

test('--score adds the same score to each report format', () => {
  const plain = JSON.parse(run(fixture, '--json').stdout);
  assert.ok(!('score' in plain));
  const { score, ...report } = JSON.parse(run(fixture, '--json', '--score').stdout);
  assert.deepEqual(report, plain);
  assert.deepEqual(score, healthScore(plain.findings));

  const markdown = run(fixture, '--score');
  assert.equal(markdown.status, 0, markdown.stderr);
  assert.deepEqual(markdown.stdout.split('\n').slice(0, 4), ['# RepoRelief maintenance plan', '', scoreSummary(score), '']);
  assert.equal(markdown.stdout.replace(scoreSummary(score) + '\n\n', ''), run(fixture).stdout);
  assert.equal(run(fixture, '--format', 'table', '--score').stdout.split('\n')[0], scoreSummary(score));
});

test('--min-score fails below the threshold and follows the configured severity', async () => {
  const root = await mkdtemp(join(tmpdir(), 'reporelief-'));
  try {
    await mkdir(join(root, '.github/workflows'), { recursive: true });
    await writeFile(join(root, '.github/workflows/ci.yml'), '');
    await writeFile(join(root, 'README.md'), 'Setup, testing and usage\n');
    for (const name of ['CONTRIBUTING.md', 'CHANGELOG.md', 'SECURITY.md', 'CODE_OF_CONDUCT.md']) await writeFile(join(root, name), '');
    for (const name of ['PULL_REQUEST_TEMPLATE.md', 'ISSUE_TEMPLATE.md']) await writeFile(join(root, name), '## Summary\n');
    // Only the license is missing, which costs 5 points.
    assert.equal(run(root, '--min-score', '95').status, 0);
    const failed = run(root, '--min-score', '96', '--format', 'sarif');
    assert.equal(failed.status, 2);
    assert.match(failed.stderr, /Health score 95\/100 \(A\) is below the minimum of 96\./);
    assert.doesNotThrow(() => JSON.parse(failed.stdout));

    await writeFile(join(root, '.reporeliefrc.json'), JSON.stringify({ severity: { 'license.missing': 'off' } }) + '\n');
    assert.equal(run(root, '--min-score', '100').status, 0);
    await writeFile(join(root, '.reporeliefrc.json'), JSON.stringify({ severity: { 'license.missing': 'high' } }) + '\n');
    assert.equal(run(root, '--min-score', '86').status, 2);
    assert.equal(run(root, '--min-score', '85').status, 0);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('score options reject values and combinations that have no effect', () => {
  for (const args of [
    ['--min-score', '101'], ['--min-score', '-1'], ['--min-score', '80.5'], ['--min-score', ''], ['--min-score'],
    ['--score', '--format', 'sarif'], ['--score', '--init-checklist'], ['--min-score', '80', '--init-checklist'],
    ['--score', '--fix-links'], ['--score', '--init'],
    ['--summary-only', '--format', 'markdown'], ['--summary-only', '--format', 'table'],
    ['--summary-only', '--format', 'sarif'], ['--summary-only', '--format', 'html'], ['--summary-only', '--format', 'csv'],
    ['--summary-only', '--init-checklist'], ['--summary-only', '--fix-links'], ['--summary-only', '--init'],
    ['--summary-only', '--watch'], ['--summary-only', '--list-rules']
  ]) {
    const result = run(fixture, ...args);
    assert.equal(result.status, 1, args.join(' '));
    assert.match(result.stderr, /RepoRelief: /);
    assert.equal(result.stdout, '');
  }
});

test('--summary-only prints a single triage line and JSON summary for clean and noisy repos', async () => {
  assert.deepEqual(findingCounts([]), { total: 0, high: 0, medium: 0, low: 0 });
  assert.equal(summaryLine([]), 'Health score: 100/100 (A) | 0 findings (0 high, 0 medium, 0 low)');
  assert.equal(
    summaryLine([finding('license.missing', 'medium')]),
    'Health score: 95/100 (A) | 1 finding (0 high, 1 medium, 0 low)'
  );

  const root = await mkdtemp(join(tmpdir(), 'reporelief-summary-'));
  try {
    await mkdir(join(root, '.github/workflows'), { recursive: true });
    await writeFile(join(root, '.github/workflows/ci.yml'), '');
    await writeFile(join(root, 'README.md'), 'Setup, testing and usage\n');
    await writeFile(join(root, 'LICENSE'), 'MIT License\n');
    for (const name of ['CONTRIBUTING.md', 'CHANGELOG.md', 'SECURITY.md', 'CODE_OF_CONDUCT.md']) {
      await writeFile(join(root, name), '');
    }
    for (const name of ['PULL_REQUEST_TEMPLATE.md', 'ISSUE_TEMPLATE.md']) {
      await writeFile(join(root, name), '## Summary\n');
    }

    const clean = run(root, '--summary-only');
    assert.equal(clean.status, 0, clean.stderr);
    assert.equal(clean.stdout, 'Health score: 100/100 (A) | 0 findings (0 high, 0 medium, 0 low)\n');

    const cleanJson = run(root, '--summary-only', '--json');
    assert.equal(cleanJson.status, 0, cleanJson.stderr);
    assert.deepEqual(JSON.parse(cleanJson.stdout), {
      score: { value: 100, grade: 'A', deductions: [] },
      counts: { total: 0, high: 0, medium: 0, low: 0 }
    });
  } finally {
    await rm(root, { recursive: true, force: true });
  }

  const full = JSON.parse(run(fixture, '--json', '--score').stdout);
  const expectedCounts = findingCounts(full.findings);
  const noisy = run(fixture, '--summary-only');
  assert.equal(noisy.status, 0, noisy.stderr);
  assert.equal(noisy.stdout, summaryLine(full.findings, full.score) + '\n');
  assert.equal(noisy.stdout.trim().split('\n').length, 1);

  const noisyJson = run(fixture, '--summary-only', '--format', 'json');
  assert.equal(noisyJson.status, 0, noisyJson.stderr);
  assert.deepEqual(JSON.parse(noisyJson.stdout), {
    score: full.score,
    counts: expectedCounts
  });

  const failedThreshold = run(fixture, '--summary-only', '--fail-on', 'high');
  assert.equal(failedThreshold.status, 2);
  assert.equal(failedThreshold.stdout, noisy.stdout);

  const failedMinScore = run(fixture, '--summary-only', '--min-score', '100');
  assert.equal(failedMinScore.status, 2);
  assert.equal(failedMinScore.stdout, noisy.stdout);
});
