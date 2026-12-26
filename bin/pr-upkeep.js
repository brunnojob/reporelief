#!/usr/bin/env node
import { appendFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { analyze } from '../src/analyze.js';
import { configName, maxConfigBytes, parseConfig } from '../src/config.js';
import { buildPrPayload, postStickyComment } from '../src/pr-upkeep.js';

const ignored = new Set(['.git', 'node_modules', 'vendor', 'dist', 'build', 'coverage', '.next', '.venv', '__pycache__']);
const binaryAsset = /\.(png|jpg|gif|zip|pdf|lock|woff2?)$/i;
const usage = 'Usage: node bin/pr-upkeep.js scan --base-ref REF [--head-ref REF] [--output FILE]\n'
  + '       node bin/pr-upkeep.js comment --comment-file FILE [--pr-number N] [--repository owner/name]';

function git(repo, args, options = {}) {
  try {
    return execFileSync('git', args, {
      cwd: repo,
      encoding: options.encoding,
      input: options.input,
      maxBuffer: 50_000_000,
      stdio: ['pipe', 'pipe', 'pipe']
    });
  } catch (error) {
    throw new Error(error.stderr?.toString().trim() || error.message);
  }
}

function parseOptions(values) {
  const options = Object.create(null);
  for (let i = 0; i < values.length; i++) {
    const key = values[i];
    if (!key.startsWith('--')) throw new Error(`Unexpected argument: ${key}`);
    const value = values[++i];
    if (value === undefined || value.startsWith('--')) throw new Error(`${key} requires a value`);
    options[key.slice(2)] = value;
  }
  return options;
}

function resolveCommit(repo, ref) {
  return git(repo, ['rev-parse', '--verify', '--end-of-options', ref + '^{commit}'], { encoding: 'utf8' }).trim();
}

function scanRevision(repo, commit) {
  const tree = git(repo, ['ls-tree', '-r', '-t', '-l', '-z', commit]);
  const entries = tree.toString('utf8').split('\0').filter(Boolean).map(record => {
    const tab = record.indexOf('\t');
    const [mode, type, oid, size] = record.slice(0, tab).trim().split(/\s+/);
    return { mode, type, oid, size: Number(size), path: record.slice(tab + 1) };
  });
  const configEntry = entries.find(entry => entry.path === configName && entry.mode !== '120000');
  let config;
  try {
    if (configEntry && (configEntry.type !== 'blob' || configEntry.size > maxConfigBytes)) {
      throw new Error('expected a regular file of at most 512 KB');
    }
    config = parseConfig(configEntry && git(repo, ['cat-file', 'blob', configEntry.oid], { encoding: 'utf8' }));
  } catch (error) {
    throw new Error(configName + ' at ' + commit + ': ' + error.message);
  }

  const availablePaths = [];
  const blobs = [];
  for (const entry of entries) {
    const { mode, type, path, size } = entry;
    if (mode === '120000' || mode === '160000' || config.ignored(path) ||
        path.split('/').some(part => ignored.has(part) || /^\.env(?:\.|$)/.test(part))) continue;
    availablePaths.push(path);
    if (availablePaths.length > 10000) throw new Error('Inventory limit exceeded (10,000 entries).');
    if (type === 'blob' && !binaryAsset.test(path) && size <= 512000) blobs.push(entry);
  }
  const files = Object.create(null);
  let bytes = 0;
  for (let index = 0; index < blobs.length; index += 32) {
    const group = blobs.slice(index, index + 32);
    const batch = git(repo, ['cat-file', '--batch'], { input: group.map(blob => blob.oid).join('\n') + '\n' });
    let offset = 0;
    for (const { path, size } of group) {
      const newline = batch.indexOf(0x0a, offset);
      const start = newline + 1;
      if (newline < 0 || batch[start + size] !== 0x0a) throw new Error('Could not read ' + path + ' from ' + commit + '.');
      const content = batch.subarray(start, start + size);
      offset = start + size + 1;
      if (content.includes(0)) continue;
      bytes += content.length;
      if (bytes > 20_000_000) throw new Error('Scan limit exceeded (20 MB). Choose a smaller repository.');
      files[path] = content.toString('utf8');
    }
  }
  return analyze(files, [], availablePaths, undefined, config);
}

async function runScan(options) {
  if (!options['base-ref']) throw new Error('scan requires --base-ref');
  const repo = resolve(options.repo || '.');
  const output = resolve(options.output || 'reporelief-pr-comment.json');
  const head = resolveCommit(repo, options['head-ref'] || 'HEAD');
  const base = git(repo, ['merge-base', resolveCommit(repo, options['base-ref']), head], { encoding: 'utf8' }).trim();
  const payload = buildPrPayload(scanRevision(repo, base), scanRevision(repo, head));
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, `${JSON.stringify(payload, null, 2)}\n`);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `has-new-issues=${payload.hasNewIssues}\ncount=${payload.count}\ncomment-file=${output}\n`);
  }
  console.log(`RepoRelief PR upkeep: ${payload.count} new finding${payload.count === 1 ? '' : 's'} (${payload.hasNewIssues ? 'comment needed' : 'skipping comment'}).`);
  console.log(`Comment payload written to ${output}`);
}

async function readPrNumber() {
  if (!process.env.GITHUB_EVENT_PATH) return undefined;
  try {
    const event = JSON.parse(await readFile(process.env.GITHUB_EVENT_PATH, 'utf8'));
    return event.pull_request?.number ?? event.issue?.number;
  } catch { return undefined; }
}

async function runComment(options) {
  if (!options['comment-file']) throw new Error('comment requires --comment-file');
  const payload = JSON.parse(await readFile(resolve(options['comment-file']), 'utf8'));
  if (payload?.schemaVersion !== 1 || typeof payload.hasNewIssues !== 'boolean' || typeof payload.body !== 'string') {
    throw new Error('Invalid RepoRelief scan payload.');
  }
  const token = options.token || process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  if (!payload.hasNewIssues && !token) {
    console.log('RepoRelief PR upkeep: no new findings; skipping PR comment.');
    return;
  }
  const repository = options.repository || process.env.GITHUB_REPOSITORY;
  const prNumber = options['pr-number'] || process.env.PR_NUMBER || (await readPrNumber());
  if (!token) throw new Error('A GitHub token is required (--token or GITHUB_TOKEN).');
  if (!repository) throw new Error('A repository is required (--repository or GITHUB_REPOSITORY).');
  if (!prNumber) throw new Error('A pull request number is required (--pr-number, PR_NUMBER or GITHUB_EVENT_PATH).');
  const result = await postStickyComment({
    token, repository, prNumber, body: payload.hasNewIssues ? payload.body : '', commentAuthor: options['comment-author'] || 'github-actions[bot]',
    apiBase: process.env.GITHUB_API_URL || 'https://api.github.com'
  });
  console.log(`RepoRelief PR upkeep: ${result.action} sticky comment${result.id ? ` (${result.id})` : ''}.`);
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  if (!command || command === '--help' || command === '-h') { console.log(usage); return; }
  if (command === 'scan') return runScan(parseOptions(rest));
  if (command === 'comment') return runComment(parseOptions(rest));
  throw new Error(`Unknown command: ${command}`);
}

main().catch(error => {
  console.error(`RepoRelief PR upkeep: ${error.message}`);
  process.exitCode = 1;
});
