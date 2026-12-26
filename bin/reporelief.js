#!/usr/bin/env node
import { lstat, readdir, readFile, realpath } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { configName, maxConfigBytes, parseConfig } from '../src/config.js';
import { analyze, toMarkdown } from '../src/analyze.js';
const args = process.argv.slice(2);
if (args.includes('--help')) {
  console.log(`Usage: node bin/reporelief.js [directory] [--json] [--changed BASE] [--config PATH]
       node bin/reporelief.js [directory] --init-checklist [--config PATH]
--config PATH overrides the default .reporeliefrc.json in the scanned directory.
--init-checklist prints Markdown tasks grouped by priority.
Reads text files only. Never runs project code. Outputs to stdout.`);
  process.exit(0);
}
const checklist = args.includes('--init-checklist');
const conflict = args.find(arg => arg === '--json' || arg === '--changed');
if (checklist && conflict) {
  console.error(`RepoRelief: ${conflict} and --init-checklist cannot be used together.`);
  process.exit(1);
}
let root, config;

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
  let directory, configPath, base;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--config' || arg === '--changed') {
      const value = args[++i];
      if (!value || value.startsWith('-')) throw new Error(`${arg} requires ${arg === '--config' ? 'a path' : 'a git revision'}`);
      if (arg === '--config') configPath = value;
      else base = value;
    } else if (arg === '--json' || arg === '--init-checklist') continue;
    else if (arg.startsWith('-')) throw new Error(`Unknown option: ${arg}`);
    else if (directory !== undefined) throw new Error('Expected one directory');
    else directory = arg;
  }
  root = await realpath(resolve(directory ?? '.'));
  config = await loadConfig(configPath ? resolve(configPath) : join(root, configName), Boolean(configPath));
  await walk();
  const changed = !base ? [] : execFileSync('git', ['diff', '--name-only', '-z', `${base}...HEAD`, '--'], { cwd: root, encoding: 'utf8', maxBuffer: 2000000 }).split('\0').filter(Boolean);
  const report = analyze(files, changed, availablePaths, config);
  if (checklist) process.stdout.write(toChecklist(report));
  else console.log(args.includes('--json') ? JSON.stringify(report, null, 2) : toMarkdown(report));
} catch (error) { console.error(`RepoRelief: ${error.message}`); process.exitCode = 1; }
