import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../src/analyze.js';
import { analyze as browserAnalyze } from '../docs/analyze.js';
import { localizeReport } from '../docs/i18n.js';

const findings = (text, config = {}) => analyze({ 'docs/README.md': text, '.reporeliefrc.json': JSON.stringify(config) })
  .findings.filter(f => f.id.startsWith('docs.fence') || f.id.startsWith('docs.json'));
const evidence = text => findings(text).flatMap(f => f.evidence);

test('reports the line where an unclosed code block starts', () => {
  for (const [text, line, fence] of [
    ['# Title\n\n```bash\nnpm test\n', 3, '```bash'],
    ['```\r\na\r\n```\r\n\r\n~~~\r\nb\r\n```', 5, '~~~'],
    ['````md\n```\nx\n```\n', 1, '````md'],
    ['1. Run\n\n   ```sh\n   npm test\n', 3, '```sh'],
    // The second block starts before the first is closed.
    ['```bash\nnpm test\n\nThen:\n\n```js\nlet a;\n```\n', 1, '```bash']
  ]) assert.deepEqual(evidence(text), [`docs/README.md:${line}: ${fence} is never closed`], text);
});

test('accepts closed blocks in lists, quotes and longer fences', () => {
  for (const text of [
    '```js\nlet a;\n```',
    '````md\n```js\nlet a;\n```\n````',
    '- ```js\n  let a;\n  ```\n- next',
    '1. Run\n\n    ```sh\n    npm test\n    ```\n',
    '> ```js\n> let a;\n> ```',
    '> ```js\n> let a;\n\nThe quote ended the block.',
    '```inline``` code',
    'Indented code:\n\n    ```js\n    an example\n',
    '```\nPlain ``` text\n```',
    '```yaml\nrun: |\n    echo "\n    ```\n    $LOG"\n```\n\n```sh\nls\n```'
  ]) assert.deepEqual(evidence(text), [], text);
});

test('reports the line of a syntax error in a json block', () => {
  for (const [json, line, message] of [
    ['{\n  "a": 1\n  "b": 2\n}', 5, 'expected "," or "}" but found "b"'],
    ['{\n  "a": 1,\n}', 5, 'expected a double-quoted key but found }'],
    ['{ a: 1 }', 3, 'expected a double-quoted key but found a'],
    ['[1, 2', 3, 'expected "," or "]" but found the end of the block'],
    ['{ "a": True }', 3, 'expected a value but found True'],
    ['{ "a" 1 }', 3, 'expected ":" but found 1'],
    ['{}\nnpm test', 4, 'expected the end of the block but found npm']
  ]) assert.deepEqual(evidence(`Example\n\`\`\`json\n${json}\n\`\`\``), [`docs/README.md:${line}: ${message}`], json);
  assert.deepEqual(evidence('> ```json\n> {\n>   "a": 1,,\n> }\n> ```'),
    ['docs/README.md:3: expected a double-quoted key but found ,']);
});

test('accepts valid JSON, parts of an object and other formats', () => {
  for (const block of [
    'json\n{ "a": [1, -2.5e3, true, null, "\\u00e9"] }', 'JSON\n[]', 'json\n', 'json title="a"\n"text"',
    'json\n"scripts": { "test": "node --test" },', 'json\n{ "a": 1 }\n{ "a": 2 }', 'json\n{ "a": 1 },\n{ "a": 2 }',
    'json\n// package.json\n{}', 'json\n{ "a": [...] }', 'json\n{ /* note */ }', 'jsonc\n{ a: 1 }', 'json5\n{ a: 1 }', 'js\n{ a: 1 }'
  ]) assert.deepEqual(evidence(`\`\`\`${block}\n\`\`\``), [], block);
  assert.deepEqual(analyze({ 'notes.txt': '```json\n{' }).findings.filter(f => /^docs\.(fence|json)/.test(f.id)), []);
});

test('findings can be configured, located, translated and reproduced in the browser', () => {
  const files = { 'README.md': '```json\n{ "a": 1, }\n```\n\n```sh\nnpm test' };
  const report = analyze(files, [], undefined, undefined, undefined, { includeLocations: true });
  const [json, fence] = ['docs.json', 'docs.fence'].map(id => report.findings.find(f => f.id.startsWith(id + ':')));
  assert.equal(json.priority, 'low');
  assert.equal(fence.priority, 'medium');
  assert.deepEqual([...json.locations, ...fence.locations], [{ path: 'README.md', line: 2 }, { path: 'README.md', line: 5 }]);
  assert.deepEqual(browserAnalyze(files), analyze(files));

  const translated = localizeReport(analyze(files), 'pt-BR').findings;
  assert.deepEqual(translated.find(f => f.id === json.id).evidence,
    ['README.md:2: esperado uma chave entre aspas duplas, mas foi encontrado }']);
  assert.deepEqual(translated.find(f => f.id === fence.id).evidence, ['README.md:5: ```sh nunca é fechado']);
  for (const finding of [json, fence]) for (const part of ['title', 'action']) {
    assert.notEqual(translated.find(f => f.id === finding.id)[part], finding[part]);
  }

  assert.deepEqual(findings(files['README.md'], { severity: { 'docs.fence': 'high', 'docs.json': 'off' } })
    .map(f => f.priority), ['high']);
});

test('Unicode line separators in prose do not interrupt Markdown analysis', () => {
  assert.deepEqual(evidence('ordinary\u2028prose\nnext\u2029paragraph'), []);
});

test('JSON in nested quotes is checked without the quote markers', () => {
  assert.deepEqual(evidence('> > ~~~json\n> > {"a": 1}\n> > ~~~'), []);
  assert.deepEqual(evidence('>> ~~~json\n>> {\n>>   "a": 1,,\n>> }\n>> ~~~'),
    ['docs/README.md:3: expected a double-quoted key but found ,']);
});

test('leaving an inner quote ends its fence before links in the outer quote', () => {
  const text = '> > ~~~md\n> > [sample](sample.md)\n> [guide](./missing.md)';
  for (const scan of [analyze, browserAnalyze]) {
    const { findings } = scan({ 'docs/README.md': text });
    assert.deepEqual(findings.filter(f => f.id.startsWith('docs.link:')).flatMap(f => f.evidence),
      ['docs/README.md:3: ./missing.md -> docs/missing.md']);
  }
});

test('an extra quote marker inside fenced code is literal', () => {
  assert.deepEqual(evidence('> ~~~md\n> > ~~~\n> ~~~'), []);
  assert.deepEqual(evidence('> ~~~json\n> > {}\n> ~~~'),
    ['docs/README.md:2: expected a value but found >']);
});
