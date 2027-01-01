import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyze } from '../src/analyze.js';
import { parseConfig } from '../src/config.js';
import { localizeReport } from '../docs/i18n.js';

const cli = fileURLToPath(new URL('../bin/reporelief.js', import.meta.url));
const found = (id, files, { sizes, config, paths } = {}) =>
  analyze(files, [], paths, undefined, config && parseConfig(JSON.stringify(config)), { sizes }).findings.filter(f => f.id === id);
const MB = 1000000;

test('root .gitignore reports missing patterns together without echoing file contents', () => {
  const files = {
    '.gitignore': '# Thumbs.db\n.DS_Store\nnode_modules/\n.env.*\nprivate.txt\n',
    'sub/.gitignore': '.env\nThumbs.db\n'
  };
  const [finding, ...rest] = found('files.gitignore', files);
  assert.deepEqual(rest, []);
  assert.equal(finding.priority, 'low');
  assert.deepEqual(finding.evidence, ['Thumbs.db', '.env']);
  assert.deepEqual(found('files.gitignore', files, { config: { ignore: ['.gitignore'] } }), []);
  assert.deepEqual(found('files.gitignore', files, { config: { severity: { 'files.gitignore': 'off' } } }), []);
});

test('root .gitignore accepts common equivalents and respects the last matching rule', () => {
  const check = text => found('files.gitignore', { '.gitignore': text });
  const clean = '/.DS_Store\r\n*.db\r\n**/node_modules\r\n.env*\r\n!.env.example\r\n';
  assert.deepEqual(check(clean), []);
  assert.deepEqual(check(clean + '!.env\n')[0].evidence, ['.env']);
  assert.deepEqual(check(clean + '!.env\n/.env\n'), []);
  assert.deepEqual(found('files.gitignore', { 'sub/.gitignore': '' }), []);
});

test('files above the limit are one low finding, largest first', () => {
  const sizes = new Map([['media/a.png', 5 * MB + 1], ['media\\b.bin', 15.2 * MB], ['ok.zip', 5 * MB]]);
  const [finding, ...rest] = found('files.large', {}, { sizes });
  assert.equal(rest.length, 0);
  assert.equal(finding.priority, 'low');
  assert.deepEqual(finding.evidence, ['media/b.bin: 15.2 MB', 'media/a.png: 5.0 MB']);
  assert.deepEqual(found('files.large', {}), [], 'no sizes, no check');
});

test('the limit, ignore globs and severity come from the config', () => {
  const sizes = new Map([['a.bin', 2 * MB], ['data/b.bin', 9 * MB]]);
  assert.deepEqual(found('files.large', {}, { sizes, config: { maxFileSizeMB: 1.5, ignore: ['data/**'] } })[0].evidence, ['a.bin: 2.0 MB']);
  assert.deepEqual(found('files.large', {}, { sizes, config: { maxFileSizeMB: 10 } }), []);
  assert.deepEqual(found('files.large', {}, { sizes, config: { severity: { 'files.large': 'off' } } }), []);
  for (const maxFileSizeMB of [0, -1, '5', null, true]) {
    assert.throws(() => parseConfig(JSON.stringify({ maxFileSizeMB })), /maxFileSizeMB/, String(maxFileSizeMB));
  }
});

test('a file with both line endings is reported when no rule covers it', () => {
  const files = { 'src/a.js': 'a\r\nb\nc\r\n', 'crlf.txt': 'a\r\nb\r\n', 'lf.txt': 'a\nb\n', 'old-mac.txt': 'a\rb\r', 'first.txt': '\nb\r\n' };
  const [finding] = found('files.line-endings', files);
  assert.equal(finding.priority, 'low');
  assert.deepEqual(finding.evidence, ['src/a.js: 2 CRLF, 1 LF', 'first.txt: 1 CRLF, 1 LF']);
  for (const name of ['.gitattributes', '.editorconfig']) {
    assert.deepEqual(found('files.line-endings', { ...files, [name]: '' }), [], name);
  }
  assert.equal(found('files.line-endings', { ...files, 'docs/.gitattributes': '' }).length, 1, 'only a root file counts');
  assert.deepEqual(found('files.line-endings', { 'crlf.txt': files['crlf.txt'], 'lf.txt': files['lf.txt'] }), []);
});

test('formatting that already drifts is reported when no root .editorconfig or .gitattributes exists', () => {
  const files = { 'src/a.js': 'a\r\nb\n', 'src/mix.js': 'function f() {\n\treturn 1;\n  return 2;\n}\n' };
  const [finding, ...rest] = found('files.formatting-config', files);
  assert.deepEqual(rest, []);
  assert.equal(finding.priority, 'low');
  assert.deepEqual(finding.evidence, [
    '1 text file with mixed CRLF and LF endings',
    '1 source file with mixed tabs and spaces'
  ]);
  for (const name of ['.editorconfig', '.gitattributes']) {
    assert.deepEqual(found('files.formatting-config', { ...files, [name]: 'root = true\n' }), [], name);
  }
  assert.equal(found('files.formatting-config', { ...files, 'docs/.editorconfig': 'root = true\n' }).length, 1,
    'only a root file counts');
  assert.deepEqual(found('files.formatting-config', { 'src/a.js': 'const a = 1;\n' }), [],
    'a repository with consistent formatting stays quiet');
  assert.deepEqual(found('files.formatting-config', files, { config: { severity: { 'files.formatting-config': 'off' } } }), []);
  assert.deepEqual(
    analyze(files, [], undefined, undefined, undefined, { scoped: true })
      .findings.filter(f => f.id === 'files.formatting-config'),
    [], 'a --changed run reports the diff, not the repository-wide gap');
});

test('.gitattributes without a text=auto or eol rule is noted once', () => {
  const files = text => ({ 'src/a.js': 'const a = 1;\n', '.gitattributes': text });
  const [finding, ...rest] = found('files.text-auto', files('*.png binary\n'));
  assert.deepEqual(rest, []);
  assert.equal(finding.priority, 'low');
  assert.deepEqual(finding.evidence, ['.gitattributes: no "text=auto" or "eol=" rule']);
  assert.equal(found('files.text-auto', files('# * text=auto\n*.png binary\n')).length, 1, 'comments are not rules');
  for (const invalid of ['* text = auto', '* -text=auto', '* custom-eol=lf']) assert.equal(found('files.text-auto', files(invalid)).length, 1);
  for (const text of ['* text=auto\n', '* text=auto eol=lf\n', '*.txt text=auto\n', '*.sh eol=lf\n', '*.txt text=auto\r\n']) {
    assert.deepEqual(found('files.text-auto', files(text)), [], JSON.stringify(text));
  }
  assert.deepEqual(found('files.text-auto', { 'src/a.js': '' }), [], 'no root .gitattributes, no finding');
  assert.deepEqual(found('files.text-auto', files('*.png binary\n'), { config: { severity: { 'files.text-auto': 'off' } } }), []);
});

test('trailing whitespace and missing final newlines are reported per file', () => {
  const files = {
    'src/a.js': 'const a = 1;  \r\nconst b = 2;\t\r\nconst c = 3;\n',
    'space.js': 'ok\r\n  \r\nok\t\r\n',
    'singular.txt': 'x \n',
    'notes.txt': 'one \ntwo\t\nthree',
    'clean.md': '# Clean\nfirst line  \nsecond line\n',
    'crlf.txt': 'a\r\nb\r\n',
    'empty.txt': '',
    'old-mac.txt': 'a\rb\r'
  };
  const [whitespace] = found('files.trailing-whitespace', files);
  assert.equal(whitespace.priority, 'low');
  assert.deepEqual(whitespace.evidence, [
    'src/a.js: 2 lines with trailing whitespace, first at line 1',
    'space.js: 2 lines with trailing whitespace, first at line 2',
    'singular.txt: 1 line with trailing whitespace, first at line 1',
    'notes.txt: 2 lines with trailing whitespace, first at line 1'
  ]);
  const [newline] = found('files.final-newline', files);
  assert.equal(newline.priority, 'low');
  assert.deepEqual(newline.evidence, [
    'notes.txt: missing final newline',
    'old-mac.txt: missing final newline'
  ]);
  assert.deepEqual(found('files.trailing-whitespace', { 'clean.md': files['clean.md'], 'empty.txt': '' }), []);
  assert.deepEqual(found('files.final-newline', { 'clean.md': files['clean.md'], 'crlf.txt': files['crlf.txt'], 'empty.txt': '' }), []);
});

test('whitespace and newline rules respect ignore globs and severity', () => {
  const files = { 'src/a.js': 'const a = 1; \n', 'vendor/b.js': 'skipped ', 'keep.txt': 'no newline' };
  const config = parseConfig(JSON.stringify({ ignore: ['vendor/**'], severity: { 'files.trailing-whitespace': 'high' } }));
  const report = analyze(files, [], undefined, undefined, config);
  const whitespace = report.findings.find(f => f.id === 'files.trailing-whitespace');
  assert.equal(whitespace.priority, 'high');
  assert.deepEqual(whitespace.evidence, ['src/a.js: 1 line with trailing whitespace, first at line 1']);
  assert.deepEqual(report.findings.find(f => f.id === 'files.final-newline').evidence, ['keep.txt: missing final newline']);
  const off = analyze(files, [], undefined, undefined, parseConfig(JSON.stringify({
    severity: {
      'files.trailing-whitespace': 'off',
      'files.final-newline': 'off',
      'files.formatting-config': 'off'
    }
  })));
  assert.deepEqual(off.findings.filter(f => f.id.startsWith('files.')), []);
});

test('all file findings are translated in the Workbench', () => {
  const report = analyze({ 'a.txt': 'a \r\nb\nc', 'src/mix.js': 'function f() {\n\treturn 1;\n  return 2;\n}\n' }, [], undefined, undefined, undefined, { sizes: new Map([['b.bin', 6 * MB]]) });
  const translated = localizeReport(report, 'pt-BR');
  for (const id of ['files.large', 'files.formatting-config', 'files.line-endings', 'files.indentation', 'files.trailing-whitespace', 'files.final-newline']) {
    const index = report.findings.findIndex(f => f.id === id);
    assert.notEqual(translated.findings[index].title, report.findings[index].title);
    assert.notEqual(translated.findings[index].action, report.findings[index].action);
  }
});

test('mixed tab and space indentation in source files is reported unless root .editorconfig exists', () => {
  const withinFile = {
    'src/mix.js': 'function demo() {\n\tconst a = 1;\n  return a;\n}\n',
    'src/jsdoc.js': '/**\n * Tab indented with aligned comment.\n */\nfunction ok() {\n\treturn 1;\n}\n'
  };
  const [finding, ...rest] = found('files.indentation', withinFile);
  assert.deepEqual(rest, []);
  assert.equal(finding.priority, 'low');
  assert.deepEqual(finding.evidence, ['src/mix.js: 1 tab, 1 space']);
  assert.deepEqual(found('files.indentation', { ...withinFile, '.editorconfig': 'root = true\n' }), []);
  assert.equal(found('files.indentation', { ...withinFile, 'sub/.editorconfig': 'root = true\n' }).length, 1, 'only root .editorconfig counts');
  assert.deepEqual(found('files.indentation', withinFile, { config: { severity: { 'files.indentation': 'off' } } }), []);
  assert.deepEqual(found('files.indentation', { 'src/jsdoc.js': withinFile['src/jsdoc.js'] }), []);

  // Cross-file mismatch within the same extension is reported, while Go tabs + JS spaces stay clean.
  const crossFile = {
    'src/a.js': 'function a() {\n\treturn 1;\n}\n',
    'src/b.js': 'function b() {\n  return 2;\n}\n'
  };
  assert.deepEqual(found('files.indentation', crossFile)[0].evidence, ['src/a.js: 1 tab', 'src/b.js: 1 space']);
  assert.deepEqual(found('files.indentation', { ...crossFile, '.editorconfig': '' }), []);

  const differentLangs = {
    'src/app.js': 'function app() {\n  return 1;\n}\n',
    'cmd/main.go': 'func main() {\n\tprintln(1)\n}\n'
  };
  assert.deepEqual(found('files.indentation', differentLangs), []);
});

test('the CLI ignores binary files and ignore globs for whitespace findings', async t => {
  const root = await mkdtemp(join(tmpdir(), 'reporelief-whitespace-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(join(root, 'note.md'), 'hello \nworld');
  await writeFile(join(root, 'binary.txt'), Buffer.from([0x61, 0x20, 0x00, 0x62]));
  await writeFile(join(root, 'image.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  await writeFile(join(root, 'ignored.txt'), 'skip ');
  await writeFile(join(root, '.reporeliefrc.json'), JSON.stringify({ ignore: ['ignored.txt'] }) + '\n');
  const report = JSON.parse(execFileSync(process.execPath, [cli, root, '--json'], { encoding: 'utf8' }));
  const whitespace = report.findings.find(f => f.id === 'files.trailing-whitespace');
  const newline = report.findings.find(f => f.id === 'files.final-newline');
  assert.deepEqual(whitespace.evidence, ['note.md: 1 line with trailing whitespace, first at line 1']);
  assert.deepEqual(newline.evidence, ['note.md: missing final newline']);
});

test('the CLI reads sizes without contents and skips ignored, LFS and dependency files', async t => {
  const root = await mkdtemp(join(tmpdir(), 'reporelief-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const large = async path => {
    await writeFile(join(root, path), '');
    await truncate(join(root, path), 6 * MB);
  };
  await mkdir(join(root, 'node_modules'));
  for (const path of ['demo.png', 'data ü.bin', 'cache.bin', 'model.onnx', 'node_modules/x.bin']) await large(path);
  await writeFile(join(root, 'notes.txt'), 'a\r\nb\n');
  await writeFile(join(root, '.gitignore'), 'cache.bin\n');
  const audit = (...args) => JSON.parse(execFileSync(process.execPath, [cli, root, ...args], { encoding: 'utf8' }));
  const evidence = report => report.findings.find(f => f.id === 'files.large').evidence.map(item => item.split(':')[0]).sort();

  let report = audit('--json');
  assert.deepEqual(evidence(report), ['cache.bin', 'data ü.bin', 'demo.png', 'model.onnx']);
  assert.ok(report.findings.some(f => f.id === 'files.line-endings'));

  execFileSync('git', ['init', '-q'], { cwd: root });
  await writeFile(join(root, '.gitattributes'), '*.onnx filter=lfs diff=lfs merge=lfs -text\n');
  report = audit('--json');
  assert.deepEqual(evidence(report), ['data ü.bin', 'demo.png']);
  assert.ok(!report.findings.some(f => f.id === 'files.line-endings'));

  const uris = audit('--format', 'sarif').runs[0].results.filter(r => r.ruleId === 'files.large')
    .map(r => r.locations[0].physicalLocation.artifactLocation.uri).sort();
  assert.deepEqual(uris, ['data%20%C3%BC.bin', 'demo.png']);
});

test('root .gitignore distinguishes the directory from its descendants', () => {
  const checked = patterns => found('files.gitignore', {
    '.gitignore': ['.DS_Store', 'Thumbs.db', '.env', ...patterns, ''].join('\n')
  });
  assert.deepEqual(checked(['node_modules/', '!node_modules/**']), []);
  assert.deepEqual(checked(['node_modules/**', '!node_modules/']), []);
  assert.deepEqual(checked(['node_modules/**', '!node_modules/**'])[0].evidence, ['node_modules/']);
});

test('zero-byte files in docs/ and scripts/ are listed together, except marker files', () => {
  const files = {
    'docs/guide.md': '',
    'scripts/deploy.sh': '',
    'packages/web/doc/api.md': '',
    'src/b.js': '',
    'CONTRIBUTING.md': '',
    'docs/.nojekyll': '',
    'docs/assets/.gitkeep': '',
    'scripts/__init__.py': '',
    'docs/blank.md': ' \n',
    'src/a.js': 'export const a = 1;\n',
    'logs/.gitkeep': '',
    '.nojekyll': '',
    'pkg/__init__.py': '',
    'pkg/py.typed': '',
    'notes.txt': ' ',
  };
  const [finding, ...rest] = found('files.empty', files);
  assert.deepEqual(rest, []);
  assert.equal(finding.priority, 'low');
  assert.deepEqual(finding.evidence, ['docs/guide.md', 'packages/web/doc/api.md', 'scripts/deploy.sh']);
  const located = analyze(files, [], Object.keys(files), undefined, undefined, { includeLocations: true })
    .findings.find(f => f.id === 'files.empty');
  assert.deepEqual(located.locations, [{ path: 'docs/guide.md' }, { path: 'packages/web/doc/api.md' }, { path: 'scripts/deploy.sh' }]);
  assert.notEqual(localizeReport(analyze(files), 'pt-BR').findings.find(f => f.id === 'files.empty').action, finding.action);
  assert.deepEqual(found('files.empty', files, { config: { ignore: ['docs/**', 'scripts/**', 'packages/**'] } }), []);
  assert.deepEqual(found('files.empty', files, { config: { severity: { 'files.empty': 'off' } } }), []);
  assert.deepEqual(found('files.empty', { 'a.txt': 'x' }), []);
});

test('the CLI reports an empty file it scanned', async () => {
  const root = await mkdtemp(join(tmpdir(), 'reporelief-empty-'));
  try {
    await mkdir(join(root, 'docs'));
    await writeFile(join(root, 'docs', 'todo.md'), '');
    await writeFile(join(root, 'docs', '.gitkeep'), '');
    await writeFile(join(root, 'README.md'), '# Demo\n');
    const report = JSON.parse(execFileSync(process.execPath, [cli, root, '--json'], { encoding: 'utf8' }));
    assert.deepEqual(report.findings.find(f => f.id === 'files.empty').evidence, ['docs/todo.md']);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
