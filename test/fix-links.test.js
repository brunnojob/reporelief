import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { suggestLinkFixes } from '../src/fix-links.js';

const cli = fileURLToPath(new URL('../bin/reporelief.js', import.meta.url));
const run = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
const fixed = (files, paths = []) => {
  const { fixes, unresolved } = suggestLinkFixes(files, [...Object.keys(files), ...paths]);
  return { text: Object.fromEntries(fixes.map(fix => [fix.path, fix.after])), unresolved };
};

async function project(files, body) {
  const root = await mkdtemp(join(tmpdir(), 'reporelief-'));
  try {
    for (const [path, text] of Object.entries(files)) {
      await mkdir(dirname(join(root, path)), { recursive: true });
      await writeFile(join(root, path), text);
    }
    await body(root);
  } finally { await rm(root, { recursive: true, force: true }); }
}

test('moved targets are linked relative to the source file, keeping query and fragment', () => {
  const { text } = fixed({
    'README.md': '[a](setup.md#install) ![b](<img/My Logo.png>) [c](./usage.md "Use")',
    'docs/guide.md': '[a](setup.md?plain=1#x) [up](docs/README.md)'
  }, ['docs/start/setup.md', 'assets/My Logo.png', 'docs/usage.md']);
  assert.deepEqual(text, {
    'README.md': '[a](docs/start/setup.md#install) ![b](<assets/My%20Logo.png>) [c](./docs/usage.md "Use")',
    'docs/guide.md': '[a](start/setup.md?plain=1#x) [up](../README.md)'
  });
});

test('the closest path wins and a tie is left alone', () => {
  const { text, unresolved } = fixed(
    { 'README.md': '[a](docs/old/setup.md)\n[b](config.md)\n[c](gone.md)' },
    ['docs/setup.md', 'examples/app/setup.md', 'one/config.md', 'two/config.md']
  );
  assert.equal(text['README.md'], '[a](docs/setup.md)\n[b](config.md)\n[c](gone.md)');
  assert.deepEqual(unresolved.map(link => [link.line, link.matches]), [[2, ['one/config.md', 'two/config.md']], [3, []]]);
});

test('external URLs, anchors, code and working links are never edited', () => {
  const line = '[a](https://example.com/setup.md) [b](#setup.md) [c](/setup.md) [d](mailto:setup.md) `[e](setup.md)` [f](docs/setup.md) ';
  const { text } = fixed({ 'README.md': `${line}[g](setup.md)\n\`\`\`\n[h](setup.md)\n\`\`\`\n` }, ['docs/setup.md']);
  assert.equal(text['README.md'], `${line}[g](docs/setup.md)\n\`\`\`\n[h](setup.md)\n\`\`\`\n`);
});

test('a definition shared by reference links is edited once', () => {
  const { text } = fixed({ 'README.md': '[one][s] and [s]\n\n[s]: setup.md "Setup"' }, ['docs/setup.md']);
  assert.equal(text['README.md'], '[one][s] and [s]\n\n[s]: docs/setup.md "Setup"');
});

test('CLI previews a diff that git can apply and edits files only with --write', async () => {
  const before = 'Title\r\n\r\n[a](setup.md) [b](setup.md#two)\r\n' + 'text\r\n'.repeat(12) + '[c](usage.md)';
  const after = before.replaceAll('(setup.md', '(docs/setup.md').replace('(usage.md', '(docs/usage.md');
  const files = { 'My notes.md': before, 'docs/setup.md': '', 'docs/usage.md': '' };
  await project(files, async root => {
    const preview = run(root, '--fix-links');
    assert.equal(preview.status, 0, preview.stderr);
    assert.match(preview.stdout, /^--- a\/My notes\.md\t\n\+\+\+ b\/My notes\.md\t\n@@ -1,6 \+1,6 @@\n/);
    assert.match(preview.stdout, /@@ -13,4 \+13,4 @@\n/);
    assert.match(preview.stderr, /Dry run: 3 links can be updated/);
    assert.equal(run('--fix-links', '--dry-run', root).stdout, preview.stdout);
    assert.equal(await readFile(join(root, 'My notes.md'), 'utf8'), before);

    const written = run('--fix-links', '--write', root);
    assert.equal(written.stdout, preview.stdout);
    assert.match(written.stderr, /Updated 3 links/);
    assert.equal(await readFile(join(root, 'My notes.md'), 'utf8'), after);
    assert.equal(run(root, '--fix-links').stdout, '');

    await writeFile(join(root, 'My notes.md'), before);
    const apply = spawnSync('git', ['apply', '-'], { cwd: root, input: preview.stdout, encoding: 'utf8' });
    assert.equal(apply.status, 0, apply.stderr);
    assert.equal(await readFile(join(root, 'My notes.md'), 'utf8'), after);
  });
});

test('CLI does not rewrite a file that is not UTF-8', async () => {
  const latin1 = Buffer.from('caf\xe9 [a](setup.md)', 'latin1');
  await project({ 'README.md': latin1, 'docs/setup.md': '' }, async root => {
    const result = run(root, '--fix-links', '--write');
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Not written: README\.md/);
    assert.deepEqual(await readFile(join(root, 'README.md')), latin1);
  });
});

test('CLI rejects options that do not fit --fix-links', () => {
  for (const args of [['--write'], ['--dry-run'], ['--fix-links', '--write', '--dry-run'], ['--fix-links', '--json'], ['--fix-links', '--init-checklist']]) {
    const result = run(...args);
    assert.equal(result.status, 1, args.join(' '));
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /^RepoRelief: --/);
  }
});

test('directory links keep their type and local config scopes the repair', async () => {
  const before = '[folder](old/guide/)\n[excluded](ignored/usage.md)\n';
  await project({
    'README.md': before,
    'new/guide': '',
    'far/away/guide/index.md': '',
    'docs/usage.md': '',
    '.reporeliefrc.json': JSON.stringify({ ignore: ['ignored/**'] })
  }, async root => {
    const result = run(root, '--fix-links', '--write');
    assert.equal(result.status, 0, result.stderr);
    assert.equal(await readFile(join(root, 'README.md'), 'utf8'),
      '[folder](far/away/guide/)\n[excluded](ignored/usage.md)\n');
    await writeFile(join(root, '.reporeliefrc.json'), '{"severity":{"docs.link":"off"}}');
    assert.equal(run(root, '--fix-links').stdout, '');
  });
});

test('repair preserves mixed line endings and skips examples in comments and code', async () => {
  const before = '[live](setup.md)\r<!-- [example](setup.md) -->\r\n' +
    '    [code](setup.md)\n[next](setup.md#details)\r';
  const after = before.replace('[live](setup.md)', '[live](docs/setup.md)')
    .replace('[next](setup.md#details)', '[next](docs/setup.md#details)');
  await project({ 'README.md': before, 'docs/setup.md': '' }, async root => {
    const written = run(root, '--fix-links', '--write');
    assert.equal(written.status, 0, written.stderr);
    assert.equal(await readFile(join(root, 'README.md'), 'utf8'), after);
    await writeFile(join(root, 'README.md'), before);
    const apply = spawnSync('git', ['apply', '-'], { cwd: root, input: written.stdout, encoding: 'utf8' });
    assert.equal(apply.status, 0, apply.stderr);
    assert.equal(await readFile(join(root, 'README.md'), 'utf8'), after);
  });
});
