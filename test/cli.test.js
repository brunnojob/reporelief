import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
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
    await writeFile(join(root, 'src/z.js'), '// TODO: simplify');
    await writeFile(join(root, 'src/a.js'), '');
    await writeFile(join(root, 'README.md'), 'Setup, testing and usage\n[guide](guide.md)');
    await writeFile(join(root, 'LICENSE'), '');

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
    await writeFile(join(root, 'README.md'), 'Setup, testing and usage');
    assert.equal(run(root, '--init-checklist'), '');
    await writeFile(join(root, 'README.md'), 'Setup, testing and usage\n[guide](a%0A%60b.md)');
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
});test('--init writes a valid starter config and refuses to overwrite without --force', async () => {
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
