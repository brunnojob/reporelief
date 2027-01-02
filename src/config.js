export const configName = '.reporeliefrc.json';
export const ignoreFileName = '.reporeliefignore';
export const maxConfigBytes = 512000;

// Every check the audit can report, with the severity used unless the
// project config overrides it under "severity". --list-rules prints this.
export const rules = [
  { id: 'docs.readme', severity: 'high', description: 'No root README found' },
  { id: 'docs.setup', severity: 'medium', description: 'README has no setup or install section' },
  { id: 'docs.testing', severity: 'medium', description: 'README has no testing section' },
  { id: 'docs.usage', severity: 'medium', description: 'README has no usage or example section' },
  { id: 'docs.link', severity: 'medium', description: 'Markdown link to a missing local target' },
  { id: 'docs.anchor', severity: 'medium', description: 'Markdown link to a missing heading anchor' },
  { id: 'docs.empty-link', severity: 'medium', description: 'Markdown link with a placeholder destination' },
  { id: 'docs.stale-path', severity: 'low', description: 'Inline code path in Markdown that no longer exists' },
  { id: 'docs.repo-url', severity: 'medium', description: 'GitHub URL with a placeholder or another repository than package.json' },
  { id: 'docs.orphan', severity: 'low', description: 'Doc page that no other page links to' },
  { id: 'docs.local-paths', severity: 'medium', description: 'Leaked personal absolute path in documentation' },
  { id: 'docs.fence', severity: 'medium', description: 'Unclosed Markdown code fence' },
  { id: 'docs.json', severity: 'low', description: 'Invalid JSON in a Markdown code block' },
  { id: 'docs.copyright', severity: 'low', description: 'Outdated copyright year range' },
  { id: 'docs.version', severity: 'low', description: 'Outdated version mentioned in the docs' },
  { id: 'docs.env-example', severity: 'low', description: 'Environment key missing from the example file' },
  { id: 'docs.placeholder', severity: 'low', description: 'Placeholder text left in README or docs' },
  { id: 'ci.missing', severity: 'high', description: 'No GitHub Actions workflow found' },
  { id: 'ci.npm-test', severity: 'medium', description: 'Missing or placeholder npm test script' },
  { id: 'ci.npm-lint', severity: 'low', description: 'No npm lint script' },
  { id: 'ci.npm-build', severity: 'low', description: 'No npm build script' },
  { id: 'ci.npm-script-path', severity: 'medium', description: 'npm script with a missing local target' },
  { id: 'ci.npm-duplicate-script', severity: 'low', description: 'npm script that repeats the command of another script' },
  { id: 'ci.npm-entry-path', severity: 'medium', description: 'package.json bin, main or module with a missing local target' },
  { id: 'ci.npm-duplicate-deps', severity: 'medium', description: 'Package listed in more than one package.json dependency section' },
  { id: 'ci.node-version', severity: 'low', description: 'No supported Node.js version declared' },
  { id: 'ci.python-version', severity: 'low', description: 'No supported Python version declared' },
  { id: 'ci.setup-version', severity: 'low', description: 'Workflow setup step without a runtime version' },
  { id: 'ci.action-version', severity: 'medium', description: 'Outdated major version of a GitHub Action' },
  { id: 'ci.workflow-concurrency', severity: 'low', description: 'Pull request workflow without a concurrency group' },
  { id: 'license.missing', severity: 'medium', description: 'No root license file found' },
  { id: 'license.mismatch', severity: 'medium', description: 'package.json license differs from the license file next to it' },
  { id: 'community.contributing', severity: 'low', description: 'No CONTRIBUTING.md in the root, docs/ or .github/' },
  { id: 'community.changelog', severity: 'low', description: 'No CHANGELOG.md in the root, docs/ or .github/' },
  { id: 'community.security', severity: 'low', description: 'No SECURITY.md in the root or .github/' },
  { id: 'community.code-of-conduct', severity: 'low', description: 'No CODE_OF_CONDUCT.md in the root or .github/' },
  { id: 'community.pr-template', severity: 'low', description: 'No pull request template in the root, docs/ or .github/' },
  { id: 'community.issue-template', severity: 'low', description: 'No issue template in .github/ISSUE_TEMPLATE/ or a legacy ISSUE_TEMPLATE.md' },
  { id: 'community.broken-template', severity: 'low', description: 'Empty or malformed GitHub issue or pull request template' },
  { id: 'tests.mapping', severity: 'medium', description: 'Source module without a matching test name' },
  { id: 'files.gitignore', severity: 'low', description: 'Common patterns missing from the root .gitignore' },
  { id: 'files.large', severity: 'low', description: 'File over the maxFileSizeMB limit' },
  { id: 'files.empty', severity: 'low', description: 'Zero-byte file in docs/ or scripts/ other than a marker such as .gitkeep' },
  { id: 'files.scratch-dir', severity: 'low', description: 'Temporary or scratch directory such as tmp/ or logs/ tracked in the repository' },
  { id: 'files.formatting-config', severity: 'low', description: 'Formatting already drifts with no root .editorconfig or .gitattributes' },
  { id: 'files.text-auto', severity: 'low', description: '.gitattributes without a text=auto or eol= normalization rule' },
  { id: 'files.line-endings', severity: 'low', description: 'Mixed CRLF and LF endings with no line-ending rule file' },
  { id: 'files.indentation', severity: 'low', description: 'Mixed tab and space indentation in source files with no .editorconfig' },
  { id: 'files.trailing-whitespace', severity: 'low', description: 'Trailing whitespace in text files' },
  { id: 'files.final-newline', severity: 'low', description: 'Text file missing its final newline' },
  { id: 'files.shebang', severity: 'low', description: 'Executable script without a shebang line' },
  { id: 'files.script-crlf', severity: 'low', description: 'CRLF line endings in an executable script' },
  { id: 'files.json-duplicate-key', severity: 'medium', description: 'Duplicate keys in a JSON file' },
  { id: 'files.lockfile-conflict', severity: 'medium', description: 'Multiple package-manager lockfiles in the same directory' },
  { id: 'files.local-paths', severity: 'medium', description: 'Hardcoded personal absolute path in code or configuration' },
  { id: 'size', severity: 'medium', description: 'Source file over 400 lines' },
  { id: 'debt', severity: 'low', description: 'TODO, FIXME or HACK markers in source files without an issue reference' },
  { id: 'empty-catch', severity: 'low', description: 'Empty catch block without a comment in JavaScript or TypeScript' }
];
export const ruleIds = rules.map(rule => rule.id);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const fail = message => { throw new Error(message); };
const relative = value => typeof value === 'string' && value.length > 0 &&
  !value.includes('\\') && value.split('/').every(part => part && part !== '.' && part !== '..');
const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Match * and ? within one segment without running a user-supplied regexp.
export function matchesPart(glob, text) {
  let p = 0, i = 0, star = -1, retry = 0;
  while (i < text.length) {
    if (glob[p] === '*') { star = p++; retry = i; }
    else if (glob[p] === '?' || glob[p] === text[i]) { p++; i++; }
    else if (star !== -1) { p = star + 1; i = ++retry; }
    else return false;
  }
  while (glob[p] === '*') p++;
  return p === glob.length;
}

// A matching directory excludes its descendants. ** consumes zero or more segments.
function ignoredBy(pattern, parts) {
  let ends = [0];
  for (const part of pattern) {
    if (part === '**') ends = Array.from({ length: parts.length - ends[0] + 1 }, (_, i) => ends[0] + i);
    else ends = ends.filter(i => i < parts.length && matchesPart(part, parts[i])).map(i => i + 1);
    if (!ends.length) return false;
  }
  return true;
}

function template(value) {
  if (!relative(value)) fail('testPatterns paths must be repo-relative templates');
  const tokens = value.match(/\{(?:path|package)\}/g) ?? [];
  if (!tokens.includes('{path}') || new Set(tokens).size !== tokens.length ||
      /[{}]/.test(value.replace(/\{(?:path|package)\}/g, ''))) {
    fail('testPatterns paths require one {path} and may contain one {package}');
  }
  const parts = value.split(/(\{path\}|\{package\})/);
  const regex = new RegExp('^' + parts.map(part =>
    part === '{path}' ? '(?<path>[\\s\\S]+)' : part === '{package}' ? '(?<package>[^/]+)' : escape(part)
  ).join('') + '$');
  return { regex, tokens };
}

// One pattern per line, read like the ignore globs of the config. Blank lines and # comments are
// skipped, \# keeps a leading #, and a trailing / naming a folder is dropped.
export function parseIgnoreFile(text = '') {
  return text.split(/\r\n|\n|\r/).map(line => line.trim())
    .filter(line => line && !line.startsWith('#'))
    .map(line => (line.startsWith('\\#') ? line.slice(1) : line).replace(/\/$/, ''));
}

// extraIgnore holds globs from .reporeliefignore and --ignore. They add to the config's ignore list.
export function parseConfig(text, extraIgnore = []) {
  let config = {};
  if (text !== undefined) {
    try { config = JSON.parse(text); } catch { fail('invalid JSON'); }
  }
  if (!object(config) || Object.keys(config).some(key => !['$schema', 'ignore', 'testPatterns', 'maxFileSizeMB', 'severity'].includes(key)))
    fail('expected an object with ignore, testPatterns, maxFileSizeMB or severity');
  const { ignore = [], testPatterns = [], maxFileSizeMB = 5, severity = {} } = config;
  if (config.$schema !== undefined && typeof config.$schema !== 'string') fail('$schema must be a string');
  if (!Array.isArray(ignore) || !ignore.every(relative)) fail('ignore must be an array of repo-relative globs');
  if (!Array.isArray(testPatterns)) fail('testPatterns must be an array of source/test mappings');
  if (typeof maxFileSizeMB !== 'number' || !(maxFileSizeMB > 0)) fail('maxFileSizeMB must be a number above 0');
  if (!object(severity) || Object.entries(severity).some(([id, level]) =>
    !ruleIds.includes(id) || !['off', 'low', 'medium', 'high'].includes(level))) fail('invalid rule or level in severity');

  for (const glob of extraIgnore) if (!relative(glob)) fail(`ignore pattern must be a repo-relative glob: ${glob}`);
  const ignores = [...ignore, ...extraIgnore].map(glob => glob.split('/'));
  const mappings = testPatterns.map(mapping => {
    if (!object(mapping) || Object.keys(mapping).some(key => !['source', 'test'].includes(key)))
      fail('testPatterns expects {source, test} mappings');
    const source = template(mapping.source);
    const test = template(mapping.test);
    if (source.tokens.length !== test.tokens.length) fail('source and test must use the same placeholders');
    return {
      test: test.regex,
      related(path) {
        const match = source.regex.exec(path);
        return match && mapping.test.replace(/\{(path|package)\}/g, (_, key) => match.groups[key]);
      }
    };
  });
  return {
    ignored: path => {
      if (!ignores.length) return false;
      const parts = path.split('/');
      return ignores.some(glob => ignoredBy(glob, parts));
    },
    mappings, severity,
    maxFileBytes: maxFileSizeMB * 1000000
  };
}
