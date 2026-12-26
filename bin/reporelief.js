#!/usr/bin/env node
import { lstat, readdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { configName, maxConfigBytes, parseConfig } from '../src/config.js';
import { analyze, toMarkdown } from '../src/analyze.js';
import { suggestLinkFixes, unifiedDiff, writeLinkFix } from '../src/fix-links.js';
import { parseArgs } from 'node:util';

function usageError(message) {
  console.error('RepoRelief: ' + message);
  process.exit(1);
}

const priorities = ['high', 'medium', 'low'];
let parsed;
try {
  parsed = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: 'boolean' },
      json: { type: 'boolean' },
      changed: { type: 'string' },
      format: { type: 'string' },
      'fail-on': { type: 'string' },
      'init-checklist': { type: 'boolean' },
      init: { type: 'boolean' },
      force: { type: 'boolean' },
      config: { type: 'string' },
      'fix-links': { type: 'boolean' },
      'dry-run': { type: 'boolean' },
      write: { type: 'boolean' }
    }
  });
} catch (error) {
  usageError(error.message);
}
const { values, positionals } = parsed;
if (values.help) {
  console.log(`Usage: reporelief [directory] [--format table|json|markdown] [--changed BASE]
                   [--fail-on high|medium|low] [--json] [--config PATH]
       reporelief [directory] --init-checklist [--config PATH]
       reporelief [directory] --init [--force] [--config PATH]
       reporelief [directory] --fix-links [--dry-run | --write] [--config PATH]
--config PATH overrides the default .reporeliefrc.json in the scanned directory.
Default output is Markdown. --json aliases --format json.
--fail-on exits 2 for findings at or above the threshold.
--init-checklist prints Markdown tasks grouped by priority.
--init writes a starter config and refuses to replace one unless --force is given.
--fix-links previews a unified diff. Add --write to apply the suggested edits.
Test matching is a filename heuristic. Coverage is never measured.`);
  process.exit(0);
}
const checklist = values['init-checklist'];
if (values.init) {
  for (const key of ['json', 'changed', 'format', 'fail-on', 'init-checklist', 'fix-links', 'dry-run', 'write']) {
    if (key in values) usageError('--' + key + ' and --init cannot be used together.');
  }
} else if (values.force) usageError('--force requires --init.');
const fixLinks = values['fix-links'];
if (fixLinks) {
  for (const key of ['json', 'changed', 'format', 'fail-on', 'init-checklist']) {
    if (key in values) usageError('--' + key + ' and --fix-links cannot be used together.');
  }
  if (values.write && values['dry-run']) usageError('--dry-run and --write cannot be used together.');
} else if (values.write || values['dry-run']) {
  usageError('--dry-run and --write require --fix-links.');
}
const threshold = values['fail-on'];
const format = values.format ?? (values.json ? 'json' : 'markdown');
if (checklist) {
  for (const key of ['json', 'changed', 'format', 'fail-on']) {
    if (key in values) usageError(`--${key} and --init-checklist cannot be used together.`);
  }
}
if (values.json && format !== 'json') usageError('Conflicting output formats');
if (!['json', 'markdown', 'table'].includes(format)) usageError('Invalid --format');
if (threshold !== undefined && !priorities.includes(threshold)) usageError('Invalid --fail-on');
if (positionals.length > 1) usageError('Expected one directory');
if (values.changed !== undefined && (!values.changed || values.changed.startsWith('-'))) {
  usageError('--changed requires a git revision');
}
if (values.config !== undefined && (!values.config || values.config.startsWith('-'))) {
  usageError('--config requires a path');
}
const directory = positionals[0] ?? '.';
let root, config;

async function initConfig() {
  const path = values.config === undefined ? join(resolve(directory), configName) : resolve(values.config);
  const starter = { $schema: 'https://raw.githubusercontent.com/brunnojob/reporelief/main/reporelief.schema.json', ignore: [], testPatterns: [], severity: {} };
  try {
    await writeFile(path, JSON.stringify(starter, null, 2) + '\n', { flag: values.force ? 'w' : 'wx' });
  } catch (error) {
    throw new Error(error.code === 'EEXIST' ? `${path} already exists. Use --force to overwrite it.` : `${path}: ${error.message}`);
  }
  console.error('Wrote %s.', path);
}

async function loadConfig(path, explicit) {
  try {
    const info = await lstat(path);
    if (!explicit && info.isSymbolicLink()) return parseConfig();
    if (!info.isFile() || info.size > maxConfigBytes) throw new Error('expected a regular file of at most 512 KB');
    return parseConfig(await readFile(path, 'utf8'));
  } catch (error) {
    if (!explicit && error.code === 'ENOENT') return parseConfig();
    throw new Error(`${path}: ${error.message}`);
  }
}
const ignored = new Set(['.git', 'node_modules', 'vendor', 'dist', 'build', 'coverage', '.next', '.venv', '__pycache__']);
const files = {};
const availablePaths = [];
const directories = new Set();
let bytes = 0;

function codeSpan(value) {
  const text = value.replace(/[\r\n]+/g, ' ');
  // A decoded Markdown destination can itself contain backticks.
  const ticks = text.match(/`+/g);
  if (!ticks) return `\`${text}\``;
  const longest = ticks.reduce((length, run) => Math.max(length, run.length), 0);
  const fence = '`'.repeat(longest + 1);
  return `${fence} ${text} ${fence}`;
}

function toChecklist({ findings }) {
  const sections = [];
  for (const priority of ['high', 'medium', 'low']) {
    const tasks = findings
      .filter(finding => finding.priority === priority)
      .flatMap(({ evidence, action }) => evidence.map(item => `- [ ] ${codeSpan(item)}: ${action}`))
      .sort();
    if (tasks.length) {
      const label = priority[0].toUpperCase() + priority.slice(1);
      sections.push(`## ${label} priority\n\n${tasks.join('\n')}`);
    }
  }
  return sections.length ? sections.join('\n\n') + '\n' : '';
}

async function walk(relative = '') {
  for (const entry of await readdir(join(root, relative), { withFileTypes: true })) {
    const path = relative ? `${relative}/${entry.name}` : entry.name;
    if (entry.isSymbolicLink() || ignored.has(entry.name) || config.ignored(path) || /^\.env(?:\.|$)/.test(entry.name)) continue;
    availablePaths.push(path);
    if (availablePaths.length > 10000) throw new Error('Inventory limit exceeded (10,000 entries).');
    if (entry.isDirectory()) {
      directories.add(path);
      await walk(path);
    }
    else if (entry.isFile()) {
      if (/\.(png|jpg|gif|zip|pdf|lock|woff2?)$/i.test(entry.name)) continue;
      const { stat } = await import('node:fs/promises');
      if ((await stat(join(root, path))).size > 512000) continue;
      const buffer = await readFile(join(root, path));
      if (buffer.includes(0)) continue;
      bytes += buffer.length;
      if (bytes > 20000000 || Object.keys(files).length >= 10000) throw new Error('Scan limit exceeded (20 MB / 10,000 files). Choose a smaller directory.');
      files[path] = buffer.toString('utf8');
    }
  }
}
async function repairLinks() {
  const { fixes, unresolved } = config.severity['docs.link'] === 'off'
    ? { fixes: [], unresolved: [] }
    : suggestLinkFixes(files, availablePaths, { directories, ignored: config.ignored });
  process.stdout.write(fixes.map(unifiedDiff).join(''));
  for (const { source, line, destination, matches } of unresolved) {
    const reason = matches.length ? 'equally close: ' + matches.join(', ') : 'no matching path';
    console.error('No suggestion: %s:%d: %s (%s)', source, line, destination, reason);
  }

  let links = 0;
  for (const fix of fixes) {
    if (values.write) {
      try {
        if (!(await writeLinkFix(root, fix))) throw new Error('file changed during the scan or is not UTF-8');
      } catch (error) {
        console.error('Not written: %s (%s).', fix.path, error.message);
        process.exitCode = 1;
        continue;
      }
    }
    links += fix.links;
  }
  const count = links + (links === 1 ? ' link' : ' links');
  console.error(values.write ? 'Updated ' + count + '.' :
    'Dry run: ' + count + ' can be updated.' + (links ? ' Add --write to edit the files.' : ''));
}

function readChanges(base) {
  const changed = [];
  const renames = new Map();
  if (base) {
    const fields = execFileSync('git', [
      'diff', '--relative', '--name-status', '--find-renames', '-z', base + '...HEAD', '--', '.'
    ], { cwd: root, encoding: 'utf8', maxBuffer: 2000000 }).split('\0');
    for (let i = 0; i < fields.length - 1;) {
      const status = fields[i++];
      const path = fields[i++];
      if (status.startsWith('R')) {
        const destination = fields[i++];
        renames.set(path, destination);
        changed.push(destination);
      } else changed.push(path);
    }
  }
  return { changed, renames };
}

function toTable(report) {
  const lines = ['Priority  Finding | Evidence | Action'];
  for (const priority of priorities) {
    for (const item of report.findings.filter(f => f.priority === priority)) {
      lines.push([priority.padEnd(8) + '  ' + item.title, item.evidence.join(', '), item.action]
        .join(' | ').replace(/[\x00-\x1f\x7f]/g, ' '));
    }
  }
  if (!report.findings.length) lines.push('No findings.');
  lines.push(...report.changePlan.checklist, ...report.changePlan.relatedTests, ...report.limitations);
  return lines.join('\n');
}

if (values.init) {
  try { await initConfig(); } catch (error) { console.error('RepoRelief: %s', error.message); process.exitCode = 1; }
} else try {
  root = await realpath(resolve(directory));
  config = await loadConfig(values.config === undefined ? join(root, configName) : resolve(values.config), values.config !== undefined);
  await walk();
  if (fixLinks) await repairLinks();
  else report();
} catch (error) { console.error('RepoRelief: %s', error.message); process.exitCode = 1; }

function report() {
  const { changed, renames } = readChanges(values.changed);
  const report = analyze(files, changed, availablePaths, renames, config);
  if (checklist) process.stdout.write(toChecklist(report));
  else if (format === 'json') console.log(JSON.stringify(report, null, 2));
  else console.log(format === 'table' ? toTable(report) : toMarkdown(report));
  if (threshold && report.findings.some(f => priorities.indexOf(f.priority) <= priorities.indexOf(threshold))) {
    process.exitCode = 2;
  }
}
