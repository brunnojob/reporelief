import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../src/analyze.js';
import { analyze as browserAnalyze } from '../docs/analyze.js';
import { localizeReport } from '../docs/i18n.js';

const manifest = fields => JSON.stringify({ name: 'sample', ...fields });
const nodeFindings = (...args) => analyze(...args).findings.filter(finding => finding.id.startsWith('ci.node-version'));
const ids = files => nodeFindings(files).map(finding => finding.id);

test('a declared engines.node range is accepted', () => {
  assert.deepEqual(ids({ 'package.json': manifest({ engines: { node: '>=22' } }) }), []);
});

test('a package.json without a Node.js version is a low-priority finding', () => {
  const [finding, ...others] = nodeFindings({ 'package.json': manifest({}) });
  assert.deepEqual(others, []);
  assert.equal(finding.id, 'ci.node-version:package.json');
  assert.equal(finding.priority, 'low');
  assert.deepEqual(finding.evidence, ['package.json', 'No engines.node, .nvmrc or .node-version']);
});

test('blank, non-string and unrelated engines values do not declare a version', () => {
  for (const engines of [null, 'node', [], {}, { npm: '>=10' }, { node: '  ' }, { node: 22 }]) {
    assert.deepEqual(ids({ 'package.json': manifest({ engines }) }), ['ci.node-version:package.json']);
  }
});

test('.nvmrc and .node-version are accepted instead, unless they are blank', () => {
  for (const name of ['.nvmrc', '.node-version']) {
    assert.deepEqual(ids({ 'package.json': manifest({}), [name]: '22\n' }), []);
    assert.deepEqual(ids({ 'package.json': manifest({}), [name]: '\n' }), ['ci.node-version:package.json']);
  }
});

test('a version declared in a parent directory covers workspace packages, not siblings', () => {
  const packages = { 'packages/one/package.json': manifest({}), 'packages/two/package.json': manifest({}) };
  assert.deepEqual(ids({ ...packages, 'package.json': manifest({ engines: { node: '>=22' } }) }), []);
  assert.deepEqual(ids({ ...packages, '.nvmrc': '22\n' }), []);
  assert.deepEqual(ids({ ...packages, '.tool-versions': 'nodejs 22.0.0\n' }), []);
  assert.deepEqual(ids({ ...packages, 'packages/one/.nvmrc': '22\n' }), ['ci.node-version:packages/two/package.json']);
});

test('.tool-versions declares Node.js only when it names a node runtime with a version', () => {
  for (const content of ['nodejs 22.0.0\n', 'node 22\r\n', 'python 3.12\nnodejs 22 # pinned\n']) {
    assert.deepEqual(ids({ 'package.json': manifest({}), '.tool-versions': content }), [], content);
  }
  for (const content of ['', 'python 3.12\n', 'nodejs\n', 'nodejs   \n', '# nodejs 22\n']) {
    assert.deepEqual(ids({ 'package.json': manifest({}), '.tool-versions': content }), ['ci.node-version:package.json'], content);
  }
});

test('a listed file that was not read is not reported as missing', () => {
  const files = { 'packages/one/package.json': manifest({}) };
  assert.deepEqual(nodeFindings(files, [], [...Object.keys(files), 'package.json']), []);
  assert.deepEqual(nodeFindings(files, [], [...Object.keys(files), '.nvmrc']), []);
  assert.deepEqual(nodeFindings(files, [], [...Object.keys(files), '.tool-versions']), []);
});

test('repositories without a valid package.json are not assessed', () => {
  assert.deepEqual(ids({ 'README.md': '# Python project', 'main.py': '' }), []);
  for (const text of ['{', 'null', '[]', '"x"']) assert.deepEqual(ids({ 'package.json': text }), []);
});

test('severity and ignore apply, and the workbench gives the same translated report', () => {
  const files = {
    'package.json': manifest({}),
    'fixture/package.json': manifest({}),
    '.reporeliefrc.json': JSON.stringify({ ignore: ['fixture'], severity: { 'ci.node-version': 'medium' } })
  };
  assert.deepEqual(nodeFindings(files).map(({ id, priority }) => [id, priority]), [['ci.node-version:package.json', 'medium']]);
  assert.deepEqual(browserAnalyze(files), analyze(files));
  const [finding] = nodeFindings(files);
  const translated = localizeReport(analyze(files), 'pt-BR').findings.find(item => item.id === finding.id);
  assert.notEqual(translated.title, finding.title);
  assert.notEqual(translated.action, finding.action);
  assert.notEqual(translated.evidence[1], finding.evidence[1]);
});

test('directories named like Node version files cannot satisfy the rule', () => {
  const files = { 'app/package.json': '{}' };
  for (const name of ['.nvmrc', '.node-version', '.tool-versions', 'package.json']) {
    const paths = [...Object.keys(files), name];
    assert.equal(nodeFindings(files, [], paths, undefined, undefined, { directories: new Set([name]) }).length, 1);
    assert.equal(nodeFindings(files, [], [...paths, name + '/child']).length, 1);
    assert.deepEqual(nodeFindings(files, [], paths), []);
  }
});
