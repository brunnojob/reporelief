// In-memory examples only. These files are displayed as text and are never executed.
const communityFiles = {
  'CHANGELOG.md': '# Changelog\nInitial demo release.\n',
  'SECURITY.md': '# Security\nFor this fictional sample, report vulnerabilities privately to a maintainer.\n',
  'CODE_OF_CONDUCT.md': '# Code of conduct\nTreat other contributors respectfully; report concerns to a maintainer.\n',
  '.github/PULL_REQUEST_TEMPLATE.md': '## Checks\n- [ ] The project tests pass.\n',
  '.github/ISSUE_TEMPLATE/bug_report.md': '---\nname: Bug report\nabout: Report a problem\n---\nVersion, steps and expected result.\n'
};
const licenseFix = project => ({ id: 'license', file: 'LICENSE', matches: id => id === 'license.missing', apply(files) {
  files.LICENSE = 'MIT License\n\nCopyright (c) 2026 ' + project + ' example contributors\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the "Software"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all\ncopies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE\nSOFTWARE.\n';
} });
export const demoPresets = {
  node: {
    files: {
      ...communityFiles,
      'CONTRIBUTING.md': '# Contributions\nRun node --test before submitting changes.\n',
      'README.md': '# Orbit API\n\nA fictional service for this interactive audit.\n\n## Usage\nnode src/session.js\n\n[Local guide](docs/setup.md)\n',
      'src/billing.js': 'export function charge(amount) {\n  // TODO handle declined payments\n  return amount;\n}\n',
      'src/session.js': 'export const expires = 3600;\n',
      'test/session.test.js': 'import { test } from "node:test";\nimport assert from "node:assert/strict";\nimport { expires } from "../src/session.js";\ntest("session expires", () => assert.equal(expires, 3600));\n'
    },
    fixes: [
      { id: 'docs', file: 'docs/setup.md', matches: id => id.startsWith('docs.'), apply(files) {
        files['README.md'] += '\n## Setup\nInstall Node.js 22+. No external packages are needed.\n\n## Testing\nnode --test\n';
        files['docs/setup.md'] = '# Setup\n\nInstall Node.js 22 or later.\n\n## Usage\nnode src/session.js\n\n## Testing\nnode --test\n';
      } },
      { id: 'tests', file: 'test/billing.test.js', matches: id => id === 'tests.mapping', apply(files) {
        files['test/billing.test.js'] = 'import { test } from "node:test";\nimport assert from "node:assert/strict";\nimport { charge } from "../src/billing.js";\ntest("returns the supplied amount", () => assert.equal(charge(20), 20));\n';
      } },
      { id: 'ci', file: '.github/workflows/check.yml', matches: id => id === 'ci.missing', apply(files) {
        files['.github/workflows/check.yml'] = 'name: Checks\non: [push, pull_request]\nconcurrency:\n  group: checks-${{ github.ref }}\n  cancel-in-progress: true\npermissions:\n  contents: read\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: actions/setup-node@v4\n        with:\n          node-version: 22\n      - run: node --test\n';
      } },
      licenseFix('Orbit API'),
      { id: 'markers', file: 'src/billing.js', matches: id => id.startsWith('debt:'), apply(files) {
        files['src/billing.js'] = files['src/billing.js'].replace('// TODO handle declined payments', '// Follow-up tracked in example issue BILL-1: declined payments');
      } }
    ]
  },
  python: {
    files: {
      ...communityFiles,
      'CONTRIBUTING.md': '# Contributions\nRun python -m unittest discover -s tests before submitting changes.\n',
      'README.md': '# Comet API\n\nA fictional Python service for this interactive audit.\n\n## Usage\npython -m src.session\n\n[Local guide](docs/setup.md)\n',
      'src/billing.py': 'def charge(amount):\n    # TODO handle declined payments\n    return amount\n',
      'src/session.py': 'EXPIRES = 3600\n\nif __name__ == "__main__":\n    print(EXPIRES)\n',
      'tests/test_session.py': 'import unittest\n\nfrom src.session import EXPIRES\n\n\nclass SessionTest(unittest.TestCase):\n    def test_expires(self):\n        self.assertEqual(EXPIRES, 3600)\n'
    },
    fixes: [
      { id: 'docs', file: 'docs/setup.md', matches: id => id.startsWith('docs.'), apply(files) {
        files['README.md'] += '\n## Setup\nInstall Python 3.12+. No external packages are needed.\n\n## Testing\npython -m unittest discover -s tests\n';
        files['docs/setup.md'] = '# Setup\n\nInstall Python 3.12 or later.\n\n## Usage\npython -m src.session\n\n## Testing\npython -m unittest discover -s tests\n';
      } },
      { id: 'tests', file: 'tests/test_billing.py', matches: id => id === 'tests.mapping', apply(files) {
        files['tests/test_billing.py'] = 'import unittest\n\nfrom src.billing import charge\n\n\nclass BillingTest(unittest.TestCase):\n    def test_returns_the_supplied_amount(self):\n        self.assertEqual(charge(20), 20)\n';
      } },
      { id: 'ci', file: '.github/workflows/check.yml', matches: id => id === 'ci.missing', apply(files) {
        files['.github/workflows/check.yml'] = 'name: Checks\non: [push, pull_request]\nconcurrency:\n  group: checks-${{ github.ref }}\n  cancel-in-progress: true\npermissions:\n  contents: read\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: actions/setup-python@v5\n        with:\n          python-version: "3.12"\n      - run: python -m unittest discover -s tests\n';
      } },
      licenseFix('Comet API'),
      { id: 'markers', file: 'src/billing.py', matches: id => id.startsWith('debt:'), apply(files) {
        files['src/billing.py'] = files['src/billing.py'].replace('# TODO handle declined payments', '# Follow-up tracked in example issue BILL-1: declined payments');
      } }
    ]
  },
  docs: {
    files: {
      ...communityFiles,
      'CONTRIBUTING.md': '# Contributions\nPreview changed pages and check their links before submitting changes.\n',
      'README.md': '# Harbor Handbook\n\nFictional guides for this interactive audit.\n\n## Getting started\n- [Arrivals](docs/arrivals.md)\n- [Berth limits](docs/berths.md#tide-limits)\n- [Night watch](docs/night-watch.md)\n\n## Usage\nRead the guide for your shift.\n\n## Testing\nPreview each changed page.\n',
      'docs/arrivals.md': '# Arrivals\n\nCall the harbor office on approach:\n\n```text\nHarbor office, requesting a berth.\n',
      'docs/berths.md': '# Berths\n\n## Tides\nCheck the tide table before assigning a berth.\n',
      'docs/storms.md': '# Storms\n\nDouble the mooring lines before high winds.\n'
    },
    fixes: [
      { id: 'links', file: 'docs/night-watch.md', matches: id => /^docs\.(?:link|anchor):/.test(id), apply(files) {
        files['README.md'] = files['README.md'].replace('berths.md#tide-limits', 'berths.md#tides');
        files['docs/night-watch.md'] = '# Night watch\n\nRecord each round in the harbor log.\n';
      } },
      { id: 'orphan', file: 'README.md', matches: id => id === 'docs.orphan', apply(files) {
        files['README.md'] = files['README.md'].replace('(docs/arrivals.md)\n', '(docs/arrivals.md)\n- [Storms](docs/storms.md)\n');
      } },
      { id: 'fence', file: 'docs/arrivals.md', matches: id => id.startsWith('docs.fence:'), apply(files) {
        files['docs/arrivals.md'] += '```\n';
      } },
      { id: 'ci', file: '.github/workflows/check.yml', matches: id => id === 'ci.missing', apply(files) {
        files['.github/workflows/check.yml'] = 'name: Checks\non: [push, pull_request]\nconcurrency:\n  group: checks-${{ github.ref }}\n  cancel-in-progress: true\npermissions:\n  contents: read\njobs:\n  docs:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: DavidAnson/markdownlint-cli2-action@v20\n        with:\n          globs: "**/*.md"\n';
      } },
      licenseFix('Harbor Handbook')
    ]
  }
};
export function createDemo(preset = 'node') { return { preset, files: { ...demoPresets[preset].files }, applied: [] }; }
export function applyDemoFix(state, id) {
  const fix = demoPresets[state.preset].fixes.find(item => item.id === id);
  if (!fix || state.applied.includes(id)) return state;
  const files = { ...state.files };
  fix.apply(files);
  return { ...state, files, applied: [...state.applied, id] };
}
