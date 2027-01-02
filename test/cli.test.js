import { test } from 'node:test';
import assert from 'node:assert/strict';
import { link, mkdtemp, mkdir, writeFile, readFile, rm, symlink } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
const cli = new URL('../bin/reporelief.js', import.meta.url);
const run = (...args) => execFileSync(process.execPath, [fileURLToPath(cli), ...args], {encoding:'utf8'});
test('CLI inventories binary assets without reading them as source text', async () => {
 const root=await mkdtemp(join(tmpdir(),'reporelief-'));
 try {
  await mkdir(join(root,'docs'));
  await writeFile(join(root,'README.md'),'![asset](docs/image.png)\n[broken](docs/absent.md)');
  await writeFile(join(root,'docs/image.png'),Buffer.from([0,1,2]));
  const report=JSON.parse(run(root,'--json'));
  assert.equal(report.summary.files,1);
  assert.deepEqual(report.findings.filter(f=>f.id.startsWith('docs.link:')).map(f=>f.evidence[0]),['README.md:2: docs/absent.md -> docs/absent.md']);
 } finally {await rm(root,{recursive:true,force:true});}
});
test('showcase report is reproducible from its fixture', async () => {
 const root=fileURLToPath(new URL('../examples/neglected-repo',import.meta.url));
 const expected=await readFile(new URL('../examples/maintenance-plan.md',import.meta.url),'utf8');
 assert.equal(run(root).replaceAll('\r\n','\n'),expected.replaceAll('\r\n','\n'));
});
test('checklist groups actionable evidence by priority in a stable order', async () => {
  const root = await mkdtemp(join(tmpdir(), 'reporelief-'));
  try {
    await mkdir(join(root, 'src'));
    await writeFile(join(root, 'src/z.js'), '// TODO: simplify\n');
    await writeFile(join(root, 'src/a.js'), '');
    await writeFile(join(root, 'README.md'), 'Setup, testing and usage\n[guide](guide.md)\n');
    await writeFile(join(root, 'LICENSE'), '');
    for (const name of ['CONTRIBUTING.md', 'CHANGELOG.md', 'SECURITY.md', 'CODE_OF_CONDUCT.md']) await writeFile(join(root, name), '');
    for (const name of ['PULL_REQUEST_TEMPLATE.md', 'ISSUE_TEMPLATE.md']) await writeFile(join(root, name), '## Summary\n');

    const output = run(root, '--init-checklist');
    assert.equal(run('--init-checklist', root), output);
    assert.deepEqual(output.trimEnd().split('\n'), [
      '## High priority',
      '',
      '- [ ] `No GitHub Actions workflow found`: Add CI that runs the actual project checks on pushes and pull requests.',
      '',
      '## Medium priority',
      '',
      '- [ ] `README.md:2: guide.md -> guide.md`: Restore the target or update the link relative to the source file directory. Only local path existence is checked.',
      ...['src/a.js', 'src/z.js'].map(path =>
        `- [ ] \`${path}\`: Check existing integration coverage first; add behavior tests for uncovered boundaries and failure paths. Filename and directory matching is a heuristic, not coverage.`
      ),
      '',
      '## Low priority',
      '',
      '- [ ] `src/z.js:1`: Validate each marker and convert actionable work into a scoped issue.'
    ]);
  } finally { await rm(root, { recursive: true, force: true }); }
});
test('checklist skips empty groups and keeps each finding on a single task line', async () => {
  const root = await mkdtemp(join(tmpdir(), 'reporelief-'));
  try {
    await mkdir(join(root, '.github/workflows'), { recursive: true });
    await writeFile(join(root, '.github/workflows/ci.yml'), '');
    await writeFile(join(root, 'LICENSE'), '');
    for (const name of ['CONTRIBUTING.md', 'CHANGELOG.md', 'SECURITY.md', 'CODE_OF_CONDUCT.md']) await writeFile(join(root, name), '');
    for (const name of ['PULL_REQUEST_TEMPLATE.md', 'ISSUE_TEMPLATE.md']) await writeFile(join(root, name), '## Summary\n');
    await writeFile(join(root, 'README.md'), 'Setup, testing and usage\n');
    assert.equal(run(root, '--init-checklist'), '');
    await writeFile(join(root, 'README.md'), 'Setup, testing and usage\n[guide](a%0A%60b.md)\n');
    const output = run(root, '--init-checklist');
    assert.match(output, /^## Medium priority\n\n- \[ \] `` README.md:2: a%0A%60b.md -> a `b.md ``: Restore [^\n]+\n$/);
  } finally { await rm(root, { recursive: true, force: true }); }
});
test('checklist rejects incompatible report options before scanning', () => {
  for (const args of [['--json'], ['--changed', 'main']]) {
    const result = spawnSync(process.execPath, [fileURLToPath(cli), '--init-checklist', ...args], { encoding: 'utf8' });
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.ok(result.stderr.includes(`${args[0]} and --init-checklist`));
  }
});
test('missing scan directory reports a CLI error without a Node stack trace', async t => {
  const root = await mkdtemp(join(tmpdir(), 'reporelief-'));

  t.after(() => rm(root, {
    recursive: true,
    force: true
  }));

  const result = spawnSync(process.execPath,
    [fileURLToPath(cli), join(root, 'missing'), '--format', 'json'],
    { encoding: 'utf8' }
  );

  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.match(result.stderr.trim(), /^RepoRelief: ENOENT: .*missing.*$/);
});

test('--output saves identical UTF-8 reports to new nested files without using stdout', async () => {
  const root = await mkdtemp(join(tmpdir(), 'reporelief-'));
  const out = await mkdtemp(join(tmpdir(), 'reporelief-out-'));
  try {
    await writeFile(join(root, 'README.md'), '[instruções](instalação.md)');
    const formats = [
      ['markdown', []], ['json', ['--json']], ['table', ['--format', 'table']], ['checklist', ['--init-checklist']]
    ];
    for (const [name, flags] of formats) {
      const target = join(out, 'nested folder', name);
      const result = spawnSync(process.execPath,
        [fileURLToPath(cli), root, ...flags, '--output', target], { encoding: 'utf8' });
      assert.equal(result.status, 0, result.stderr);
      assert.equal(result.stdout, '');
      assert.match(result.stderr, /Report written to /);
      assert.deepEqual(await readFile(target), Buffer.from(run(root, ...flags), 'utf8'));
    }

    const target = join(out, 'threshold.json');
    const threshold = spawnSync(process.execPath,
      [fileURLToPath(cli), root, '--json', '--fail-on', 'high', '--output', target], { encoding: 'utf8' });
    assert.equal(threshold.status, 2, threshold.stderr);
    assert.equal(threshold.stdout, '');
    assert.deepEqual(JSON.parse(await readFile(target, 'utf8')), JSON.parse(run(root, '--json')));
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(out, { recursive: true, force: true });
  }
});

test('--output refuses to overwrite an existing file and rejects write modes', async () => {
  const root = await mkdtemp(join(tmpdir(), 'reporelief-'));
  try {
    const target = join(root, 'README.md');
    await writeFile(target, '# Existing work');
    const runOutput = (...flags) => spawnSync(process.execPath,
      [fileURLToPath(cli), root, '--output', target, ...flags], { encoding: 'utf8' });
    const result = runOutput();
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /already exists/);
    for (const mode of ['--init', '--fix-links']) {
      const incompatible = runOutput(mode);
      assert.equal(incompatible.status, 1);
      assert.match(incompatible.stderr, /cannot be used together/);
    }
    assert.equal(await readFile(target, 'utf8'), '# Existing work');
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('--init writes a valid starter config and refuses to overwrite without --force', async () => {
  const root = await mkdtemp(join(tmpdir(), 'reporelief-'));
  const file = join(root, '.reporeliefrc.json');
  try {
    run(root, '--init');
    const starter = JSON.parse(await readFile(file, 'utf8'));
    assert.match(starter.$schema, /reporelief\.schema\.json$/);
    await writeFile(file, '{"ignore":["a"]}');
    const refused = spawnSync(process.execPath, [fileURLToPath(cli), root, '--init'], { encoding: 'utf8' });
    assert.equal(refused.status, 1);
    assert.match(refused.stderr, /--force/);
    assert.equal(await readFile(file, 'utf8'), '{"ignore":["a"]}');
    run(root, '--init', '--force');
    assert.deepEqual(JSON.parse(await readFile(file, 'utf8')), starter);
    assert.equal(JSON.parse(run(root, '--json')).summary.files, 1);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('--init --force replaces a regular config without modifying hard-linked files', async () => {
  const root = await mkdtemp(join(tmpdir(), 'reporelief-'));
  try {
    const original = join(root, 'original.json');
    const target = join(root, 'custom config.json');
    await writeFile(original, '{"ignore":["fixtures"]}');
    await link(original, target);
    run(root, '--init', '--force', '--config', target);
    assert.equal(await readFile(original, 'utf8'), '{"ignore":["fixtures"]}');
    assert.deepEqual(JSON.parse(await readFile(target, 'utf8')).ignore, []);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('--init --force refuses a symbolic-link config destination', { skip: process.platform === 'win32' }, async () => {
  const root = await mkdtemp(join(tmpdir(), 'reporelief-'));
  try {
    const original = join(root, 'original.json');
    const target = join(root, '.reporeliefrc.json');
    await writeFile(original, '{"ignore":["fixtures"]}');
    await symlink(original, target, 'file');
    const result = spawnSync(process.execPath, [fileURLToPath(cli), root, '--init', '--force'], { encoding: 'utf8' });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /not a regular file/);
    assert.equal(await readFile(original, 'utf8'), '{"ignore":["fixtures"]}');
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('--only and --skip filter single and multiple rule families', async () => {
  const root = await mkdtemp(join(tmpdir(), 'reporelief-'));
  try {
    await mkdir(join(root, 'src'));
    await writeFile(join(root, 'README.md'), 'Setup, testing and usage\n[guide](missing.md)');
    await writeFile(join(root, 'src/a.js'), '// TODO: simplify');
    await writeFile(join(root, 'src/a.test.js'), '');
    const json = (...args) => {
      const result = spawnSync(process.execPath, [fileURLToPath(cli), root, '--json', ...args], { encoding: 'utf8' });
      assert.equal(result.status, 0, result.stderr);
      return JSON.parse(result.stdout);
    };
    const ids = report => report.findings.map(finding => finding.id.split(':', 1)[0]);

    const single = json('--only', 'debt');
    assert.deepEqual(ids(single), ['debt']);
    assert.equal(single.summary.findings, 1);

    const skipped = json('--skip', 'debt');
    assert.ok(!ids(skipped).includes('debt'));
    assert.ok(ids(skipped).includes('docs.link'));
    assert.equal(skipped.summary.findings, skipped.findings.length);

    const comma = json('--only', 'docs.link,debt');
    const repeated = json('--only', 'docs.link', '--only', 'debt');
    assert.deepEqual(new Set(ids(comma)), new Set(['docs.link', 'debt']));
    assert.deepEqual(repeated.findings, comma.findings);
    assert.equal(comma.summary.findings, 2);

    const skipComma = json('--skip', 'docs.link,debt');
    const skipRepeated = json('--skip', 'docs.link', '--skip', 'debt');
    assert.deepEqual(skipRepeated.findings, skipComma.findings);
    assert.ok(!ids(skipComma).includes('docs.link'));
    assert.ok(!ids(skipComma).includes('debt'));
    assert.ok(ids(skipComma).includes('ci.missing'));

    const overlap = json('--only', 'docs.link,debt', '--skip', 'debt');
    assert.deepEqual(ids(overlap), ['docs.link']);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('--only and --skip reject unknown or empty rule IDs before scanning', async () => {
  const root = await mkdtemp(join(tmpdir(), 'reporelief-'));
  try {
    for (const [args, pattern] of [
      [['--only', 'docs.unknown'], /Unknown rule.*docs\.unknown/],
      [['--skip', 'unknown'], /Unknown rule.*unknown/],
      [['--only', 'docs.link,unknown'], /Unknown rule.*unknown/],
      [['--only', ''], /requires at least one rule/],
      [['--skip', 'docs.link,'], /requires at least one rule/],
      [['--init', '--only', 'debt'], /--only and --init cannot be used together/],
      [['--fix-links', '--skip', 'debt'], /--skip and --fix-links cannot be used together/]
    ]) {
      const result = spawnSync(process.execPath, [fileURLToPath(cli), root, ...args], { encoding: 'utf8' });
      assert.equal(result.status, 1, args.join(' '));
      assert.equal(result.stdout, '');
      assert.match(result.stderr, pattern);
    }
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('rule filters apply to every report format, checklists, scores and thresholds', async () => {
  const root = await mkdtemp(join(tmpdir(), 'reporelief-'));
  try {
    await mkdir(join(root, 'src'));
    await writeFile(join(root, 'README.md'), 'Setup, testing and usage\n[guide](missing.md)');
    await writeFile(join(root, 'src/a.js'), '// TODO: simplify');
    await writeFile(join(root, 'src/a.test.js'), '');
    const filters = ['--only', 'docs.link,debt'];
    const runFiltered = (...args) => spawnSync(process.execPath, [fileURLToPath(cli), root, ...filters, ...args], { encoding: 'utf8' });

    const json = JSON.parse(runFiltered('--json', '--score').stdout);
    assert.deepEqual(new Set(json.findings.map(finding => finding.id.split(':', 1)[0])), new Set(['docs.link', 'debt']));
    assert.equal(json.summary.findings, 2);
    assert.equal(json.score.value, 94);

    const markdown = runFiltered();
    assert.equal(markdown.status, 0, markdown.stderr);
    assert.match(markdown.stdout, /Repair a missing local Markdown target/);
    assert.match(markdown.stdout, /Triage maintenance markers/);
    assert.doesNotMatch(markdown.stdout, /Make checks repeatable|Clarify reuse permissions/);

    const table = runFiltered('--format', 'table');
    assert.equal(table.status, 0, table.stderr);
    assert.match(table.stdout, /Repair a missing local Markdown target/);
    assert.doesNotMatch(table.stdout, /Make checks repeatable|Clarify reuse permissions/);

    const checklist = runFiltered('--init-checklist');
    assert.equal(checklist.status, 0, checklist.stderr);
    assert.match(checklist.stdout, /missing\.md/);
    assert.match(checklist.stdout, /src\/a\.js:1/);
    assert.doesNotMatch(checklist.stdout, /GitHub Actions workflow|license/);

    const sarif = JSON.parse(runFiltered('--format', 'sarif').stdout);
    assert.deepEqual(new Set(sarif.runs[0].tool.driver.rules.map(rule => rule.id)), new Set(['docs.link', 'debt']));
    assert.deepEqual(new Set(sarif.runs[0].results.map(result => result.ruleId)), new Set(['docs.link', 'debt']));

    const html = runFiltered('--format', 'html');
    assert.equal(html.status, 0, html.stderr);
    assert.match(html.stdout, /Repair a missing local Markdown target/);
    assert.match(html.stdout, /Triage maintenance markers/);
    assert.doesNotMatch(html.stdout, /Make checks repeatable|Clarify reuse permissions/);

    // The fixture has a high-priority CI finding; excluding it makes the high threshold pass.
    const fullFail = spawnSync(process.execPath, [fileURLToPath(cli), root, '--json', '--fail-on', 'high'], { encoding: 'utf8' });
    assert.equal(fullFail.status, 2, fullFail.stderr);
    const filteredPass = runFiltered('--json', '--fail-on', 'high');
    assert.equal(filteredPass.status, 0, filteredPass.stderr);
    assert.equal(runFiltered('--json', '--min-score', '95').status, 2);
    assert.equal(runFiltered('--json', '--min-score', '94').status, 0);
  } finally { await rm(root, { recursive: true, force: true }); }
});
test('--fail-on exits 2 at or above every severity threshold and 0 below it', () => {
  const example = fileURLToPath(new URL('../examples/neglected-repo', import.meta.url));
  const audit = (...flags) => spawnSync(process.execPath, [fileURLToPath(cli), example, ...flags], { encoding: 'utf8' });
  // The fixture reports one high, two medium and six low findings.
  const lowOnly = ['--only', 'community.contributing,community.changelog,community.security,community.code-of-conduct,community.pr-template,community.issue-template'];
  assert.equal(audit(...lowOnly, '--fail-on', 'low').status, 2);
  assert.equal(audit(...lowOnly, '--fail-on', 'medium').status, 0);
  assert.equal(audit(...lowOnly, '--fail-on', 'high').status, 0);
  const mediumOnly = ['--only', 'docs.link,license.missing'];
  assert.equal(audit(...mediumOnly, '--fail-on', 'high').status, 0);
  assert.equal(audit(...mediumOnly, '--fail-on', 'medium').status, 2);
  assert.equal(audit(...mediumOnly, '--fail-on', 'low').status, 2);
  // The whole fixture has a high finding, so every threshold fails.
  for (const threshold of ['high', 'medium', 'low']) assert.equal(audit('--fail-on', threshold).status, 2);
  assert.equal(audit('--summary-only', '--fail-on', 'low').status, 2);
  assert.equal(audit('--fail-on', 'urgent').status, 1);
  assert.match(audit('--help').stdout, /--fail-on high\|medium\|low/);
});

test('rule filters keep --summary-only counts and exit codes aligned with the findings', async () => {
  const root = await mkdtemp(join(tmpdir(), 'reporelief-'));
  try {
    await mkdir(join(root, 'src'));
    await writeFile(join(root, 'README.md'), 'Setup, testing and usage\n[guide](missing.md)');
    await writeFile(join(root, 'src/a.js'), '// TODO: simplify');
    await writeFile(join(root, 'src/a.test.js'), '');
    const runCli = (...args) => spawnSync(process.execPath, [fileURLToPath(cli), root, ...args], { encoding: 'utf8' });
    const full = JSON.parse(runCli('--json').stdout);
    const family = name => full.findings.filter(finding => finding.id.split(':', 1)[0] === name).length;
    const counts = (...args) => {
      const result = runCli('--summary-only', '--json', ...args);
      assert.equal(result.status, 0, result.stderr);
      return JSON.parse(result.stdout).counts;
    };

    assert.ok(family('debt') > 0 && family('docs.link') > 0 && family('ci.missing') > 0);
    assert.equal(counts('--only', 'debt').total, family('debt'));
    assert.equal(counts('--skip', 'debt').total, full.findings.length - family('debt'));
    assert.equal(counts('--only', 'docs.link,debt').total, family('docs.link') + family('debt'));
    assert.equal(counts('--skip', 'docs.link', '--skip', 'debt').total,
      full.findings.length - family('docs.link') - family('debt'));

    // ci.missing is the only high finding here, so the threshold follows the filter.
    assert.equal(runCli('--json', '--fail-on', 'high').status, 2);
    assert.equal(runCli('--json', '--only', 'debt', '--fail-on', 'high').status, 0);
    assert.equal(runCli('--json', '--skip', 'ci.missing', '--fail-on', 'high').status, 0);
    assert.equal(runCli('--json', '--only', 'docs.link', '--fail-on', 'low').status, 2);
  } finally { await rm(root, { recursive: true, force: true }); }
});
