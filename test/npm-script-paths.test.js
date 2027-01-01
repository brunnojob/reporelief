import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { analyze } from '../src/analyze.js';
import { analyze as browserAnalyze } from '../docs/analyze.js';

const manifest = scripts => JSON.stringify({ name: 'sample', scripts });
const pathFindings = files => analyze(files).findings.filter(finding => finding.id.startsWith('ci.npm-script-path'));

test('existing relative script paths and non-path commands are accepted', () => {
  const files = {
    'package.json': manifest({
      build: 'node scripts/build.js',
      start: './bin/cli.js',
      chain: 'NODE_ENV=production node scripts/build.js && ./bin/cli.js --help',
      test: 'node --test tests/unit.test.js',
      eval: 'node -e "process.exit(13)"',
      lint: 'eslint .',
      deps: './node_modules/.bin/tsc -p tsconfig.json',
      dir: './scripts',
      glob: 'node scripts/*.js',
      variable: 'node "$(pwd)/scripts/build.js"',
      quoted: 'node "scripts/build.js"'
    }),
    'scripts/build.js': '',
    'bin/cli.js': '',
    'tests/unit.test.js': '',
    'README.md': '# sample'
  };
  assert.deepEqual(pathFindings(files), []);
});

test('missing relative script targets are reported with the script and resolved path', () => {
  const files = {
    'package.json': manifest({
      build: 'node scripts/build.js',
      demo: './bin/cli.js --help',
      chain: 'npm run build && node tools/missing.mjs',
      quoted: 'node "scripts/missing.js"',
      first: './shared/missing.js',
      second: 'node shared/missing.js'
    }),
    'README.md': '# sample'
  };
  assert.deepEqual(pathFindings(files).map(({ id, priority, evidence }) => [id, priority, evidence]), [
    ['ci.npm-script-path:package.json:scripts/build.js', 'medium', ['package.json', 'scripts.build -> scripts/build.js']],
    ['ci.npm-script-path:package.json:bin/cli.js', 'medium', ['package.json', 'scripts.demo -> bin/cli.js']],
    ['ci.npm-script-path:package.json:tools/missing.mjs', 'medium', ['package.json', 'scripts.chain -> tools/missing.mjs']],
    ['ci.npm-script-path:package.json:scripts/missing.js', 'medium', ['package.json', 'scripts.quoted -> scripts/missing.js']],
    ['ci.npm-script-path:package.json:shared/missing.js', 'medium', ['package.json', 'scripts.first, scripts.second -> shared/missing.js']]
  ]);
});

test('monorepos resolve relative to each package.json, honor ignore and severity, and keep browser parity', () => {
  const files = {
    'packages/one/package.json': manifest({ build: 'node ../shared/build.js', lint: './tools/lint.js' }),
    'packages/shared/build.js': '',
    'packages/one/tools/lint.js': '',
    'packages/two/package.json': manifest({ start: 'node scripts/server.js' }),
    'fixture/package.json': manifest({ start: 'node missing.js' }),
    '.reporeliefrc.json': JSON.stringify({ ignore: ['fixture'], severity: { 'ci.npm-script-path': 'high' } })
  };
  assert.deepEqual(pathFindings(files).map(({ id, priority, evidence }) => [id, priority, evidence]), [
    ['ci.npm-script-path:packages/two/package.json:packages/two/scripts/server.js', 'high',
      ['packages/two/package.json', 'scripts.start -> packages/two/scripts/server.js']]
  ]);
  assert.deepEqual(browserAnalyze(files), analyze(files));
  const off = { ...files, '.reporeliefrc.json': JSON.stringify({ ignore: ['fixture'], severity: { 'ci.npm-script-path': 'off' } }) };
  assert.equal(pathFindings(off).length, 0);
});

test('CLI includes missing npm script paths in the JSON report', async t => {
  const root = await mkdtemp(join(tmpdir(), 'reporelief-npm-paths-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(join(root, 'package.json'), manifest({ build: 'node scripts/build.js' }) + '\n');
  await writeFile(join(root, '.reporeliefrc.json'), JSON.stringify({
    severity: {
      'docs.readme': 'off', 'ci.missing': 'off', 'ci.npm-test': 'off', 'ci.npm-lint': 'off', 'ci.npm-build': 'off', 'ci.node-version': 'off',
      'license.missing': 'off', 'community.contributing': 'off', 'community.changelog': 'off', 'community.security': 'off',
      'community.code-of-conduct': 'off', 'community.pr-template': 'off', 'community.issue-template': 'off', 'size': 'off', 'tests.mapping': 'off'
    }
  }) + '\n');
  const result = spawnSync(process.execPath, [fileURLToPath(new URL('../bin/reporelief.js', import.meta.url)), root, '--json'], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).findings.map(finding => finding.id), ['ci.npm-script-path:package.json:scripts/build.js']);
});

test('only executable targets in a known working directory produce findings', () => {
  assert.deepEqual(pathFindings({
    'package.json': manifest({
      message: 'echo ./example.js',
      args: 'node scripts/build.js ./out.json',
      quoted: 'echo "example && node missing.js"',
      cd: 'cd scripts && node build.js',
      eval: 'node -e "console.log(1)" ./label.json',
      ignored: 'node generated/entry.js',
      extension: 'node scripts/build'
    }),
    'scripts/build.js': '',
    '.reporeliefrc.json': JSON.stringify({ ignore: ['generated'] })
  }), []);
});
