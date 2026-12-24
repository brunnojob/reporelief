#!/usr/bin/env node
import { readdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { analyze, toMarkdown } from '../src/analyze.js';
import { suggestLinkFixes, unifiedDiff } from '../src/fix-links.js';
const args = process.argv.slice(2);
if (args.includes('--help')) {
  console.log(`Usage: node bin/reporelief.js [directory] [--json] [--changed BASE]
       node bin/reporelief.js [directory] --init-checklist
       node bin/reporelief.js [directory] --fix-links [--dry-run | --write]
--init-checklist prints Markdown tasks grouped by priority.
--fix-links prints a diff that points broken relative Markdown links to moved files.
Only --write edits files. Reads text files only. Never runs project code. Outputs to stdout.`);
  process.exit(0);
}
const checklist = args.includes('--init-checklist');
const conflict = args.find(arg => arg === '--json' || arg === '--changed');
if (checklist && conflict) {
  console.error(`RepoRelief: ${conflict} and --init-checklist cannot be used together.`);
  process.exit(1);
}
const fixLinks = args.includes('--fix-links');
const write = args.includes('--write');
const mixed = args.find(arg => ['--json', '--changed', '--init-checklist'].includes(arg));
const usage = fixLinks && mixed ? `${mixed} and --fix-links cannot be used together.`
  : write && args.includes('--dry-run') ? '--dry-run and --write cannot be used together.'
  : !fixLinks && (write || args.includes('--dry-run')) ? '--dry-run and --write need --fix-links.' : '';
if (usage) {
  console.error(`RepoRelief: ${usage}`);
  process.exit(1);
}
const flags = new Set(['--json', '--changed', '--init-checklist', '--fix-links', '--dry-run', '--write']);
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--changed') { if (!args[++i] || args[i].startsWith('-')) throw new Error('--changed requires a git revision'); }
  else if (args[i].startsWith('-') && !flags.has(args[i])) throw new Error(`Unknown option: ${args[i]}`);
}
const first = checklist || fixLinks ? args.find(arg => !arg.startsWith('-')) : args[0];
const directory = first && !first.startsWith('-') ? first : '.';
const root = await realpath(resolve(directory));
const ignored = new Set(['.git', 'node_modules', 'vendor', 'dist', 'build', 'coverage', '.next', '.venv', '__pycache__']);
const files = {};
const availablePaths = [];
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

async function repairLinks() {
  const { fixes, unresolved } = suggestLinkFixes(files, availablePaths);
  process.stdout.write(fixes.map(unifiedDiff).join(''));
  for (const { source, line, destination, matches } of unresolved) {
    console.error(`No suggestion: ${source}:${line}: ${destination} (${matches.length ? `equally close: ${matches.join(', ')}` : 'no path has this name'})`);
  }
  let links = 0;
  for (const fix of fixes) {
    if (write) {
      const path = join(root, fix.path);
      // Unchanged since the scan, and valid UTF-8, so nothing but the links can change.
      if (!(await readFile(path)).equals(Buffer.from(fix.before))) {
        console.error(`Not written: ${fix.path} changed during the scan or is not UTF-8.`);
        process.exitCode = 1;
        continue;
      }
      await writeFile(path, fix.after);
    }
    links += fix.links;
  }
  const count = `${links} link${links === 1 ? '' : 's'}`;
  console.error(write ? `Updated ${count}.` : `Dry run: ${count} can be updated.${links ? ' Add --write to edit the files.' : ''}`);
}

async function walk(relative = '') {
  for (const entry of await readdir(join(root, relative), { withFileTypes: true })) {
    const path = relative ? `${relative}/${entry.name}` : entry.name;
    if (entry.isSymbolicLink() || ignored.has(entry.name) || /^\.env(?:\.|$)/.test(entry.name)) continue;
    availablePaths.push(path);
    if (availablePaths.length > 10000) throw new Error('Inventory limit exceeded (10,000 entries).');
    if (entry.isDirectory()) await walk(path);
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
try {
  await walk();
  if (fixLinks) await repairLinks();
  else report();
} catch (error) { console.error(`RepoRelief: ${error.message}`); process.exitCode = 1; }

function report() {
  const index = args.indexOf('--changed');
  const changed = index < 0 ? [] : execFileSync('git', ['diff', '--name-only', '-z', `${args[index + 1]}...HEAD`, '--'], { cwd: root, encoding: 'utf8', maxBuffer: 2000000 }).split('\0').filter(Boolean);
  const result = analyze(files, changed, availablePaths);
  if (checklist) process.stdout.write(toChecklist(result));
  else console.log(args.includes('--json') ? JSON.stringify(result, null, 2) : toMarkdown(result));
}
