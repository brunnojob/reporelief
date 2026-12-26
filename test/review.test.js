import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

function run(root, ...args) {
  return spawnSync(process.execPath, ['bin/reporelief.js', root, ...args], { encoding: 'utf8' });
}

test('review unchanged callers after Git renames a page', t => {
  const root = mkdtempSync(join(tmpdir(), 'review-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-c', 'user.name=Fixture',
    '-c', 'user.email=test@example.org', '-c', 'commit.gpgsign=false', ...args], { cwd: root });
  git('init', '-q');
  mkdirSync(join(root, 'nested'));
  writeFileSync(join(root, 'old.md'), '# Page');
  writeFileSync(join(root, 'README.md'), [
    '# Setup usage testing', '[page](old.md#intro)', '[external](https://example.org)',
    '[anchor](#intro)', '~~~', '[example](missing.md)', '~~~'
  ].join('\n'));
  writeFileSync(join(root, 'nested/index.md'), '[guide][p]\n\n[p]: ../old.md');
  git('add', '.');
  git('commit', '-qm', 'before');
  git('mv', 'old.md', 'new page.md');
  git('commit', '-qm', 'rename');
  const review = format => run(root, '--changed', 'HEAD~1', '--format', format).stdout;
  const report = JSON.parse(review('json'));
  const links = report.findings.filter(f => f.id.startsWith('docs.link:'));
  assert.deepEqual(links.map(f => f.evidence[0]).sort(), [
    'README.md:2: old.md#intro -> old.md', 'nested/index.md:1: ../old.md -> old.md'
  ]);
  const markdown = review('markdown');
  for (const link of links) {
    assert.match(link.action, /Git rename suggestion: new page\.md/);
    assert.ok(markdown.includes(link.action));
    assert.ok(report.changePlan.checklist.some(item => item.includes(link.evidence[0]) && markdown.includes(item)));
  }
  assert.doesNotMatch(run(root, '--json').stdout, /Git rename suggestion/);
  assert.equal(git('status', '--porcelain').length, 0);
});

test('formats and inclusive priority thresholds', () => {
  const audit = (...args) => run('examples/neglected-repo', ...args);
  assert.equal(audit('--format', 'markdown').stdout, audit().stdout);
  assert.equal(audit('--format', 'json').stdout, audit('--json').stdout);
  const table = audit('--format', 'table', '--fail-on', 'medium');
  assert.equal(table.status, 2);
  assert.match(table.stdout, /^Priority +Finding/);
  assert.match(table.stdout, /heuristic/);
  assert.equal(audit('--fail-on', 'unknown').status, 1);
  assert.equal(audit('--format', 'html').status, 1);
  assert.equal(run('.', '--fail-on', 'high').status, 0);
});
