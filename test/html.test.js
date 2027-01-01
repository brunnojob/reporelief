import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyze } from '../src/analyze.js';
import { parseConfig } from '../src/config.js';
import { toHtml } from '../src/html.js';

const cli = fileURLToPath(new URL('../bin/reporelief.js', import.meta.url));
const example = fileURLToPath(new URL('../examples/neglected-repo', import.meta.url));
const run = (...args) => execFileSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
const sampleFiles = () => ({
  'README.md': '# App\n[guide](docs/missing.md)\n',
  'docs/notes.md': '# Notes\nTODO: tidy\n',
  'src/app.js': 'export const add = (a, b) => a + b;\n'
});
const sample = () => analyze(sampleFiles(), [], Object.keys(sampleFiles()), new Map(), parseConfig(), { includeLocations: true });

test('HTML report is one self-contained file with no external requests', () => {
  const html = toHtml(sample());
  assert.ok(html.startsWith('<!doctype html>\n<html lang="en">'));
  assert.match(html, /<meta charset="utf-8">/);
  assert.match(html, /Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"/);
  assert.match(html, /<style>[\s\S]+<\/style>/);
  assert.match(html, /<script>[\s\S]+<\/script>/);
  assert.doesNotMatch(html, /<link\b|<script[^>]+\bsrc=|<img\b|@import|url\(/i);
  assert.doesNotMatch(html, /https?:\/\//);
  assert.doesNotMatch(html, /\b(?:fetch|XMLHttpRequest|WebSocket|sendBeacon)\b/);
});

test('findings are grouped by file and repository-wide findings stay separate', () => {
  const report = sample();
  const html = toHtml(report);
  const counts = new Map();
  for (const finding of report.findings) {
    const file = finding.locations?.[0]?.path ?? 'Repository-wide';
    counts.set(file, (counts.get(file) ?? 0) + 1);
  }
  const headings = [...html.matchAll(/<h2>([^<]+) <span class="count">(\d+)<\/span><\/h2>/g)];
  assert.deepEqual(headings.map(([, file]) => file), ['README.md', 'docs/notes.md', 'src/app.js', 'Repository-wide']);
  for (const [, file, count] of headings) assert.equal(Number(count), counts.get(file), file);
  assert.ok(headings.length > 1);

  const plain = analyze(sampleFiles(), [], Object.keys(sampleFiles()), new Map(), parseConfig());
  const plainHtml = toHtml(plain);
  assert.equal([...plainHtml.matchAll(/<h2>[^<]+ <span class="count">/g)].length, 1);
  assert.match(plainHtml, /<h2>Repository-wide <span class="count">\d+<\/span><\/h2>/);
});

test('report includes severity filter pills, counts and search for the inline script', () => {
  const report = sample();
  const html = toHtml(report);
  const count = priority => report.findings.filter(finding => finding.priority === priority).length;
  assert.match(html, new RegExp(`<button type="button" class="pill" data-filter="all" aria-pressed="true">All <span class="count">${report.findings.length}</span></button>`));
  for (const priority of ['high', 'medium', 'low']) {
    assert.match(html, new RegExp(`data-filter="${priority}" aria-pressed="false">${priority[0].toUpperCase()}${priority.slice(1)} <span class="count">${count(priority)}</span></button>`));
  }
  assert.match(html, /<input id="search" type="search"/);
  assert.match(html, new RegExp(`Showing ${report.findings.length} of ${report.findings.length} findings`));
  assert.match(html, /data-search="high make checks repeatable add ci that runs the actual project checks on pushes and pull requests\.  no github actions workflow found"/);
  assert.match(html, /getAttribute\('data-search'\)/);
  assert.match(html, /addEventListener\('input', apply\)/);
});

test('HTML escapes finding text, paths, plan and score content', () => {
  const evil = '<script>alert("x")</script> & \'quote\'';
  const escaped = '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;quote&#39;';
  const html = toHtml({
    summary: { files: 1, sourceFiles: 1, testFiles: 0, findings: 1 },
    findings: [{ id: 'docs.link:x', priority: 'high', title: evil, evidence: [`docs/${evil}.md`], action: `Fix ${evil}`, locations: [{ path: `docs/${evil}.md`, line: 3 }] }],
    changePlan: { changed: [], relatedTests: [`tests/${evil}.js`], checklist: [`Check ${evil}`] },
    limitations: [`Limit ${evil}`],
    score: { value: 42, grade: evil, deductions: [{ rule: evil, points: 5 }] }
  });
  assert.ok(!html.includes(evil));
  assert.ok(!html.includes('<script>alert'));
  assert.ok(html.includes(escaped));
  assert.ok(html.includes(`<h2>docs/${escaped}.md <span class="count">1</span></h2>`));
  assert.ok(html.includes(`data-search="high ${escaped}`));
  assert.ok(html.includes(`<li><code>docs/${escaped}.md</code></li>`));
  assert.ok(html.includes(`<p class="action">Fix ${escaped}</p>`));
  assert.ok(html.includes(`Health score: <strong>42/100 (${escaped})</strong> · Points lost: ${escaped} -5`));
  assert.ok(html.includes(`<li>Check ${escaped}</li>`));
  assert.ok(html.includes(`<li>tests/${escaped}.js</li>`));
  assert.ok(html.includes(`<li>Limit ${escaped}</li>`));
});

test('empty findings render a clean report without filter controls', () => {
  const html = toHtml({
    summary: { files: 2, sourceFiles: 1, testFiles: 1, findings: 0 },
    findings: [], changePlan: { changed: [], relatedTests: [], checklist: [] }, limitations: ['Static heuristics only.']
  });
  assert.match(html, /<p class="empty">No findings\.<\/p>/);
  assert.doesNotMatch(html, /data-filter=|id="search"|class="finding"/);
  assert.match(html, /2 files · 1 source files · 1 test files · 0 findings/);
  assert.match(html, /<p>No related tests identified\.<\/p>/);
  assert.match(html, /<li>Static heuristics only\.<\/li>/);
});

test('HTML includes the change review, limits and optional health score', () => {
  const html = run(example, '--score', '--format', 'html');
  assert.match(html, /Health score: <strong>69\/100 \(D\)<\/strong> · Points lost: ci\.missing -15/);
  assert.match(html, /<h2>Change review<\/h2>/);
  assert.match(html, /<h2>Limits<\/h2>/);
  assert.match(html, /<h2>docs\/guide\.md <span class="count">1<\/span><\/h2>/);
  assert.match(html, /<h2>Repository-wide <span class="count">8<\/span><\/h2>/);
  assert.equal(run(example, '--format', 'html').includes('Health score:'), false);
});

test('CLI writes the HTML report to stdout and --output, and keeps threshold exit codes', async () => {
  const out = await mkdtemp(join(tmpdir(), 'reporelief-html-'));
  try {
    const html = run(example, '--format', 'html');
    assert.ok(html.startsWith('<!doctype html>'));
    assert.match(html, /data-filter="high"/);
    assert.match(html, /<h2>docs\/guide\.md <span class="count">1<\/span><\/h2>/);
    assert.match(run('--help'), /--format table\|json\|markdown\|sarif\|html/);

    const target = join(out, 'report.html');
    const written = spawnSync(process.execPath, [cli, example, '--format', 'html', '--output', target], { encoding: 'utf8' });
    assert.equal(written.status, 0, written.stderr);
    assert.equal(written.stdout, '');
    assert.deepEqual(await readFile(target), Buffer.from(html, 'utf8'));

    const failing = spawnSync(process.execPath, [cli, example, '--format', 'html', '--fail-on', 'high'], { encoding: 'utf8' });
    assert.equal(failing.status, 2, failing.stderr);
    assert.ok(failing.stdout.startsWith('<!doctype html>'));

    const conflicting = spawnSync(process.execPath, [cli, example, '--json', '--format', 'html'], { encoding: 'utf8' });
    assert.equal(conflicting.status, 1);
    assert.match(conflicting.stderr, /Conflicting output formats/);
  } finally {
    await rm(out, { recursive: true, force: true });
  }
});
