import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { analyze } from '../src/analyze.js';
import { analyze as browserAnalyze } from '../docs/analyze.js';
import { parseConfig } from '../src/config.js';

const cli = fileURLToPath(new URL('../bin/reporelief.js', import.meta.url));
const pkg = fields => JSON.stringify({ name: 'sample', ...fields });
const found = (id, files, { config, options } = {}) =>
  analyze(files, [], undefined, undefined, config && parseConfig(JSON.stringify(config)), options)
    .findings.filter(finding => finding.id === id);

test('scripts in a bin/ folder need a shebang line for their runtime', () => {
  const files = {
    'bin/cli.js': 'console.log("hi");\n',
    'bin/deploy.sh': 'set -e\n',
    'bin/tool': 'echo hi\n'
  };
  const [finding, ...rest] = found('files.shebang', files);
  assert.deepEqual(rest, []);
  assert.equal(finding.priority, 'low');
  assert.deepEqual(finding.evidence, [
    'bin/cli.js: no shebang line; start the file with #!/usr/bin/env node',
    'bin/deploy.sh: no shebang line; start the file with #!/bin/sh',
    'bin/tool: no shebang line'
  ]);
  assert.match(finding.action, /#!\/usr\/bin\/env node/);
});

test('package.json bin entries and shell scripts outside bin/ are checked too', () => {
  const files = {
    'package.json': pkg({ bin: { sample: './cli.js', other: 'bin/render' } }),
    'cli.js': 'console.log("hi");\n',
    'bin/render.js': 'console.log("hi");\n',
    'tools/setup.sh': 'set -e\n',
    'packages/two/package.json': pkg({ bin: 'tool' }),
    'packages/two/tool.js': 'console.log("hi");\n'
  };
  assert.deepEqual(found('files.shebang', files)[0].evidence, [
    'cli.js: no shebang line; start the file with #!/usr/bin/env node',
    'bin/render.js: no shebang line; start the file with #!/usr/bin/env node',
    'tools/setup.sh: no shebang line; start the file with #!/bin/sh',
    'packages/two/tool.js: no shebang line; start the file with #!/usr/bin/env node'
  ]);
});

test('scripts with a shebang line and LF endings pass both checks', () => {
  const files = {
    'bin/cli.js': '#!/usr/bin/env node\nconsole.log("hi");\n',
    'bin/deploy.sh': '#!/bin/sh\nset -e\n',
    'tools/release.py': '#!/usr/bin/env python3\nprint(1)\n'
  };
  assert.deepEqual(found('files.shebang', files), []);
  assert.deepEqual(found('files.script-crlf', files), []);
});

test('CRLF line endings in an executable script are counted per file', () => {
  const files = {
    'bin/deploy.sh': '#!/bin/sh\r\nset -e\r\necho hi\r\n',
    'tools/release.py': '#!/usr/bin/env python3\r\nprint(1)\r\n',
    'bin/cli.js': '#!/usr/bin/env node\nconsole.log("hi");\n'
  };
  const [finding, ...rest] = found('files.script-crlf', files);
  assert.deepEqual(rest, []);
  assert.equal(finding.priority, 'low');
  assert.deepEqual(finding.evidence, ['bin/deploy.sh: 3 CRLF lines', 'tools/release.py: 2 CRLF lines']);
  assert.match(finding.action, /LF/);
  assert.deepEqual(found('files.shebang', files), [], 'both files already start with a shebang');
});

test('a script that is missing a shebang and uses CRLF reports both findings', () => {
  const files = { 'bin/deploy.sh': 'set -e\r\necho hi\r\n' };
  assert.deepEqual(found('files.shebang', files)[0].evidence, ['bin/deploy.sh: no shebang line; start the file with #!/bin/sh']);
  assert.deepEqual(found('files.script-crlf', files)[0].evidence, ['bin/deploy.sh: 2 CRLF lines']);
});

test('ordinary files, empty files and generated folders are left alone', () => {
  const files = {
    'README.md': '# Sample\r\n\r\nText\r\n',
    'src/app.js': 'const value = 1;\r\n',
    'dist/cli.js': 'console.log("hi");\r\n',
    'node_modules/pkg/bin/cli.js': 'console.log("hi");\n',
    'bin/notes.md': 'Notes\r\n',
    'bin/empty.js': '',
    'bin/empty': ''
  };
  assert.deepEqual(found('files.shebang', files), []);
  assert.deepEqual(found('files.script-crlf', files), []);
});

test('the execute bit reported by the CLI marks a script as executable', () => {
  const files = { 'tools/run.js': 'console.log("hi");\n', 'docs/notes.md': 'Notes\r\n' };
  const executables = new Set(['tools/run.js', 'docs\\notes.md']);
  assert.deepEqual(found('files.shebang', files, { options: { executables } })[0].evidence,
    ['tools/run.js: no shebang line; start the file with #!/usr/bin/env node']);
  assert.deepEqual(found('files.shebang', files), [], 'no mode information, no finding');
});

test('Windows-style paths are normalized in evidence and severity config disables a check', () => {
  const files = { 'bin\\cli.js': 'console.log("hi");\n', 'bin\\deploy.sh': 'set -e\r\n' };
  assert.deepEqual(found('files.shebang', files)[0].evidence, [
    'bin/cli.js: no shebang line; start the file with #!/usr/bin/env node',
    'bin/deploy.sh: no shebang line; start the file with #!/bin/sh'
  ]);
  assert.deepEqual(found('files.shebang', files, { config: { severity: { 'files.shebang': 'off' } } }), []);
  assert.deepEqual(found('files.script-crlf', files, { config: { severity: { 'files.script-crlf': 'off' } } }), []);
  assert.deepEqual(found('files.script-crlf', files, { config: { ignore: ['bin/**'] } }), []);
});

test('the browser and CLI engines report the same script findings', () => {
  const files = { 'bin/cli.js': 'console.log("hi");\r\n', 'tools/setup.sh': 'set -e\n' };
  assert.deepEqual(browserAnalyze(files), analyze(files));
  assert.deepEqual(browserAnalyze(files).findings.filter(f => f.id.startsWith('files.s')).map(f => f.id),
    ['files.shebang', 'files.script-crlf']);
});

test('CLI reports shebang and CRLF script findings in the JSON report', async t => {
  const root = await mkdtemp(join(tmpdir(), 'reporelief-scripts-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(join(root, 'bin-deploy.sh'), '#!/bin/sh\r\nset -e\r\n');
  await writeFile(join(root, 'package.json'), pkg({ bin: { sample: 'bin-deploy.sh' } }) + '\n');
  await writeFile(join(root, '.reporeliefrc.json'), JSON.stringify({
    severity: {
      'docs.readme': 'off', 'ci.missing': 'off', 'ci.npm-test': 'off', 'ci.npm-lint': 'off', 'ci.npm-build': 'off',
      'ci.node-version': 'off', 'license.missing': 'off', 'community.contributing': 'off', 'community.changelog': 'off', 'community.security': 'off',
      'community.code-of-conduct': 'off', 'community.pr-template': 'off', 'community.issue-template': 'off',
      'size': 'off', 'tests.mapping': 'off', 'files.final-newline': 'off'
    }
  }) + '\n');
  const result = spawnSync(process.execPath, [cli, root, '--json'], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).findings.map(finding => finding.id), ['files.script-crlf']);
});

test('do not recommend a POSIX shell for TypeScript or unknown interpreters', () => {
  const files = { 'bin/run.ts': 'let n: number = 1;', 'bin/job.ksh': 'print ok' };
  assert.deepEqual(found('files.shebang', files)[0].evidence, [
    'bin/run.ts: no shebang line',
    'bin/job.ksh: no shebang line; start the file with #!/usr/bin/env ksh'
  ]);
});
