import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { analyze } from '../src/analyze.js';
import { analyze as browserAnalyze } from '../docs/analyze.js';
import { localizeReport } from '../docs/i18n.js';

const findings = files => analyze(files).findings.filter(({ id }) => id.startsWith('docs.env-example'));
const missing = (code, { path = 'src/app.js', example = 'KNOWN=1\n' } = {}) =>
  findings({ '.env.example': example, [path]: code }).flatMap(({ evidence }) => evidence.map(item => /: (\w+) is not in/.exec(item)[1]));

test('variables read in code but missing from .env.example are reported with their first line', () => {
  const [finding, ...others] = findings({
    '.env.example': 'KNOWN=value\n',
    'src/app.js': 'const a = process.env.KNOWN;\nconst b = process.env.API_KEY;\nconst c = process.env.API_KEY;\n',
    'src/db.py': 'import os\nurl = os.environ["DATABASE_URL"]\n'
  });
  assert.deepEqual(others, []);
  assert.equal(finding.id, 'docs.env-example:.env.example');
  assert.equal(finding.priority, 'low');
  assert.deepEqual(finding.evidence, [
    'src/app.js:2: API_KEY is not in .env.example',
    'src/db.py:2: DATABASE_URL is not in .env.example'
  ]);
});

test('common ways to read a variable are recognized', () => {
  for (const code of ['process.env.TOKEN', 'process.env["TOKEN"]', "process.env['TOKEN'] ?? ''", 'process.env?.TOKEN',
    'import.meta.env.TOKEN', 'const { TOKEN } = process.env', 'const { KNOWN, TOKEN: token = "x" } = process.env;',
    'if (process.env.TOKEN === "1") {}', 'const url = "https://a.test"; f(process.env.TOKEN)', 'const s = `${process.env.TOKEN}`']) {
    assert.deepEqual(missing(code), ['TOKEN'], code);
  }
  for (const code of ['os.getenv("TOKEN")', "os.getenv('TOKEN', '')", "os.environ['TOKEN']", 'os.environ.get("TOKEN")', 'getenv("TOKEN")']) {
    assert.deepEqual(missing(code, { path: 'app/main.py' }), ['TOKEN'], code);
  }
});

test('writes, comments, computed names and provided variables are left out', () => {
  assert.deepEqual(missing(`process.env.SET = '1';
process.env['SET_TOO'] ||= '1';
// process.env.COMMENTED
/* process.env.BLOCK */
process.env[name];
const { HOST } = config.env;
use(process.env.NODE_ENV, process.env.CI, process.env.PATH, process.env.npm_package_version, process.env.GITHUB_TOKEN);
`), []);
  assert.deepEqual(missing('"""os.environ["DOC"]"""\nos.environ["SET"] = "1"  # os.getenv("COMMENTED")\n', { path: 'main.py' }), []);
  assert.deepEqual(missing('process.env.TOKEN', { path: 'test/app.test.js' }), []);
  assert.deepEqual(missing('process.env.TOKEN', { path: 'docs/guide.md' }), []);
});

test('a variable named only inside a string is not a read', () => {
  assert.deepEqual(missing("const help = 'set process.env.TOKEN first';"), []);
  assert.deepEqual(missing('const help = "set process.env.TOKEN first";'), []);
  assert.deepEqual(missing('const help = `set process.env.TOKEN first`;'), []);
  assert.deepEqual(missing('const help = `escaped \\${process.env.TOKEN}`;'), []);
  assert.deepEqual(missing('const help = `value ${process.env.TOKEN}, not process.env.OTHER`;'), ['TOKEN']);
  assert.deepEqual(missing("const token = process.env['TOKEN'];"), ['TOKEN']);
  assert.deepEqual(missing('help_text = "call os.getenv(\'TOKEN\') first"', { path: 'main.py' }), []);
  assert.deepEqual(missing("help_text = 'os.environ[\"TOKEN\"]'", { path: 'main.py' }), []);
  assert.deepEqual(missing('text = f"value {os.getenv(\'TOKEN\')}, not os.getenv(\'OTHER\')"', { path: 'main.py' }), ['TOKEN']);
  assert.deepEqual(missing('token = os.getenv("TOKEN")', { path: 'main.py' }), ['TOKEN']);
});

test('exported and commented-out keys are documented', () => {
  const code = 'f(process.env.A, process.env.B, process.env.C, process.env.D)';
  assert.deepEqual(missing(code, { example: 'export A=\r\n# B=optional\r\n  C = 1\r\n# D is described here\r\n' }), ['D']);
});

test('each file is compared with the nearest .env.example', () => {
  const result = findings({
    '.env.example': 'ROOT=\n', 'packages/api/.env.example': 'API=\n',
    'packages/api/src/a.js': 'process.env.API; process.env.ROOT;', 'packages/web/b.js': 'process.env.API; process.env.ROOT;'
  });
  assert.deepEqual(result.map(({ evidence }) => evidence), [
    ['packages/web/b.js:1: API is not in .env.example'],
    ['packages/api/src/a.js:1: ROOT is not in packages/api/.env.example']
  ]);
  assert.deepEqual(findings({ 'src/a.js': 'process.env.TOKEN' }), []);
  assert.deepEqual(findings({ 'api/.env.example': '', 'src/a.js': 'process.env.TOKEN' }), []);
});

test('the browser engine agrees and the finding is translated', () => {
  const files = { '.env.example': 'A=\n', 'src/a.js': 'process.env.TOKEN' };
  assert.deepEqual(browserAnalyze(files), analyze(files));
  const finding = localizeReport(analyze(files), 'pt-BR').findings.find(({ id }) => id.startsWith('docs.env-example'));
  assert.equal(finding.title, 'Documentar variáveis de ambiente no .env.example');
  assert.deepEqual(finding.evidence, ['src/a.js:1: TOKEN não está em .env.example']);
});

test('the CLI reads .env.example but no file with real values', async () => {
  const root = await mkdtemp(join(tmpdir(), 'reporelief-'));
  try {
    await writeFile(join(root, '.env.example'), 'KNOWN=\n');
    for (const name of ['.env', '.env.local', '.env.example.local']) await writeFile(join(root, name), 'TOKEN=super-secret-value\n');
    await writeFile(join(root, 'app.js'), 'use(process.env.KNOWN, process.env.TOKEN);\n');
    const { stdout } = spawnSync(process.execPath, [fileURLToPath(new URL('../bin/reporelief.js', import.meta.url)), root, '--json'], { encoding: 'utf8' });
    const report = JSON.parse(stdout);
    assert.equal(report.summary.files, 2);
    assert.deepEqual(report.findings.find(({ id }) => id === 'docs.env-example:.env.example').evidence, ['app.js:1: TOKEN is not in .env.example']);
    assert.doesNotMatch(stdout, /super-secret|\.env\.local/);
  } finally { await rm(root, { recursive: true, force: true }); }
});
