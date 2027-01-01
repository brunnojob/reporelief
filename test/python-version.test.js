import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../src/analyze.js';
import { analyze as browserAnalyze } from '../docs/analyze.js';
import { localizeReport } from '../docs/i18n.js';

const pythonFindings = (...args) => analyze(...args).findings.filter(finding => finding.id.startsWith('ci.python-version'));
const ids = files => pythonFindings(files).map(finding => finding.id);
const project = '[project]\nname = "sample"\n';

test('a Python project without a version is a low-priority finding', () => {
  const [finding, ...others] = pythonFindings({ 'pyproject.toml': project, 'requirements.txt': 'flask\n' });
  assert.deepEqual(others, []);
  assert.equal(finding.id, 'ci.python-version:pyproject.toml');
  assert.equal(finding.priority, 'low');
  assert.deepEqual(finding.evidence, ['pyproject.toml', 'No requires-python, python_requires or .python-version']);
  assert.deepEqual(ids({ 'requirements.txt': 'flask\n' }), ['ci.python-version:requirements.txt']);
  assert.deepEqual(ids({ 'requirements.txt': 'flask\n', 'pyproject.toml': project }), ['ci.python-version:pyproject.toml']);
});

test('requires-python and the Poetry python dependency are accepted', () => {
  for (const text of [
    project + 'requires-python = ">=3.10"\n',
    project.replaceAll('\n', '\r\n') + "requires-python='>=3.10' # tested\r\n",
    '[tool.poetry]\nname = "sample"\n\n[tool.poetry.dependencies]\npython = "^3.10"\n',
    '[tool.poetry]\nname = "sample"\n\n[tool.poetry.dependencies]\npython = { version = "^3.10" }\n'
  ]) assert.deepEqual(ids({ 'pyproject.toml': text }), [], text);
});

test('blank, commented and unrelated values do not declare a version', () => {
  for (const text of [
    project + 'requires-python = ""\n',
    project + '# requires-python = ">=3.10"\n',
    project + '[tool.sample]\nrequires-python = ">=3.10"\n',
    '[tool.poetry]\nname = "sample"\n[tool.poetry.dependencies]\npython-dateutil = "^2.9"\n'
  ]) assert.deepEqual(ids({ 'pyproject.toml': text }), ['ci.python-version:pyproject.toml'], text);
  assert.deepEqual(ids({ 'requirements.txt': 'flask\n', '.python-version': '\n' }), ['ci.python-version:requirements.txt']);
  assert.deepEqual(ids({ 'requirements.txt': 'flask\n', 'setup.py': '# python_requires=">=3.10"\n' }), ['ci.python-version:requirements.txt']);
});

test('.python-version, setup.cfg and setup.py are accepted instead', () => {
  for (const [name, text] of [
    ['.python-version', '3.12\n'],
    ['setup.cfg', '[options]\npython_requires = >=3.10\n'],
    ['setup.py', 'setup(name="sample", python_requires=">=3.10")\n']
  ]) {
    assert.deepEqual(ids({ 'requirements.txt': 'flask\n', [name]: text }), [], name);
    assert.deepEqual(ids({ 'pyproject.toml': '[build-system]\nrequires = ["setuptools"]\n', [name]: text }), [], name);
  }
});

test('.tool-versions declares Python only when it names python with a version', () => {
  for (const content of ['python 3.12\n', 'python 3.12.1 # pinned\r\n', 'nodejs 22.0.0\npython 3.12\n']) {
    assert.deepEqual(ids({ 'requirements.txt': 'flask\n', '.tool-versions': content }), [], content);
  }
  for (const content of ['', 'nodejs 22.0.0\n', 'python\n', 'python   \n', '# python 3.12\n']) {
    assert.deepEqual(ids({ 'requirements.txt': 'flask\n', '.tool-versions': content }), ['ci.python-version:requirements.txt'], content);
  }
});

test('files that do not describe a Python project are not assessed', () => {
  assert.deepEqual(ids({ 'pyproject.toml': '[tool.ruff]\nline-length = 100\n' }), []);
  assert.deepEqual(ids({ 'docs/requirements.txt': 'mkdocs\n' }), []);
  assert.deepEqual(ids({ 'package.json': '{}', 'main.py': '' }), []);
});

test('a version declared in a parent directory covers packages, not siblings', () => {
  const packages = { 'packages/one/pyproject.toml': project, 'packages/two/requirements.txt': 'flask\n' };
  assert.deepEqual(ids({ ...packages, '.python-version': '3.12\n' }), []);
  assert.deepEqual(ids({ ...packages, 'packages/one/.python-version': '3.12\n' }), ['ci.python-version:packages/two/requirements.txt']);
});

test('Node.js and Python versions are checked separately in a polyglot repository', () => {
  const versions = files => analyze(files).findings.map(finding => finding.id).filter(id => /^ci\.(?:node|python)-version/.test(id)).sort();
  const files = { 'web/package.json': '{}', 'api/pyproject.toml': project };
  assert.deepEqual(versions(files), ['ci.node-version:web/package.json', 'ci.python-version:api/pyproject.toml']);
  assert.deepEqual(versions({ ...files, '.nvmrc': '22\n' }), ['ci.python-version:api/pyproject.toml']);
  assert.deepEqual(versions({ ...files, '.python-version': '3.12\n' }), ['ci.node-version:web/package.json']);
  assert.deepEqual(versions({ ...files, '.nvmrc': '22\n', '.python-version': '3.12\n' }), []);
});

test('a listed file that was not read is not reported as missing, but a directory is', () => {
  const files = { 'api/requirements.txt': 'flask\n' };
  for (const name of ['.python-version', '.tool-versions', 'pyproject.toml', 'setup.cfg', 'setup.py']) {
    const paths = [...Object.keys(files), name];
    assert.deepEqual(pythonFindings(files, [], paths), [], name);
    assert.equal(pythonFindings(files, [], [...paths, name + '/child']).length, 1, name);
    assert.equal(pythonFindings(files, [], paths, undefined, undefined, { directories: new Set([name]) }).length, 1, name);
  }
});

test('severity and ignore apply, and the workbench gives the same translated report', () => {
  const files = {
    'requirements.txt': 'flask\n',
    'fixture/requirements.txt': 'flask\n',
    '.reporeliefrc.json': JSON.stringify({ ignore: ['fixture'], severity: { 'ci.python-version': 'medium' } })
  };
  assert.deepEqual(pythonFindings(files).map(({ id, priority }) => [id, priority]), [['ci.python-version:requirements.txt', 'medium']]);
  assert.deepEqual(browserAnalyze(files), analyze(files));
  const [finding] = pythonFindings(files);
  const translated = localizeReport(analyze(files), 'pt-BR').findings.find(item => item.id === finding.id);
  assert.notEqual(translated.title, finding.title);
  assert.notEqual(translated.action, finding.action);
  assert.notEqual(translated.evidence[1], finding.evidence[1]);
});

test('empty setup settings and unrelated config sections do not declare a version', () => {
  for (const [name, content] of [
    ['setup.cfg', '[options]\npython_requires =\nzip_safe = true\n'],
    ['setup.cfg', '[metadata]\npython_requires = >=3.10\n'],
    ['setup.py', 'setup(name="demo", python_requires="")\n']
  ]) {
    const files = { 'requirements.txt': 'flask\n', [name]: content };
    assert.deepEqual(ids(files), ['ci.python-version:requirements.txt']);
    assert.deepEqual(browserAnalyze(files), analyze(files));
  }
});
