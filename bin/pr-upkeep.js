#!/usr/bin/env node
import { appendFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { analyze } from '../src/analyze.js';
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
  const options = {};
  for (let i = 0; i < values.length; i++) {
    const key = values[i];
    if (!key.startsWith('--')) throw new Error(`Unexpected argument: ${key}`);
    const value = values[++i];
    if (value === undefined || value.startsWith('--')) throw new Error(`${key} requires a value`);
    options[key.slice(2)] = value;
  }
  return options;
}

function scanRevision(repo, ref) {
  const commit = git(repo, ['rev-parse', '--verify', `${ref}^{commit}`], { encoding: 'utf8' }).trim();
  const tree = git(repo, ['ls-tree', '-r', '-l', '-z', commit]);
  const availablePaths = [];
  const blobs = [];
  for (const record of tree.toString('utf8').split('\0').filter(Boolean)) {
    const tab = record.indexOf('\t');
    const [mode, , oid, size] = record.slice(0, tab).trim().split(/\s+/);
    const path = record.slice(tab + 1);
    const parts = path.split('/');
    if (mode === '120000' || mode === '160000' || parts.some(part => ignored.has(part) || /^\.env(?:\.|$)/.test(part))) continue;
    availablePaths.push(path);
    if (availablePaths.length > 10000) throw new Error('Inventory limit exceeded (10,000 entries).');
    if (!binaryAsset.test(path) && Number(size) <= 512000) blobs.push({ oid, path });
  }
  const files = {};
  if (!blobs.length) return { files, availablePaths };
  const batch = git(repo, ['cat-file', '--batch'], { input: `${blobs.map(blob => blob.oid).join('\n')}\n` });
  let offset = 0;
  let bytes = 0;
  for (const blob of blobs) {
    const newline = batch.indexOf(0x0a, offset);
    if (newline < 0) throw new Error(`Could not read ${blob.path} from ${commit}.`);
    const size = Number(batch.subarray(offset, newline).toString('utf8').split(' ')[2]);
    const start = newline + 1;
    const content = batch.subarray(start, start + size);
    offset = start + size + 1;
    if (content.includes(0)) continue;
    bytes += content.length;
    if (bytes > 20_000_000 || Object.keys(files).length >= 10000) throw new Error('Scan limit exceeded (20 MB / 10,000 files). Choose a smaller repository.');
    files[blob.path] = content.toString('utf8');
  }
  return { files, availablePaths };
}

async function runScan(options) {
  if (!options['base-ref']) throw new Error('scan requires --base-ref');
  const repo = resolve(options.repo || '.');
  const output = resolve(options.output || 'reporelief-pr-comment.json');
  const base = scanRevision(repo, options['base-ref']);
  const head = scanRevision(repo, options['head-ref'] || 'HEAD');
  const payload = buildPrPayload(
    analyze(base.files, [], base.availablePaths),
    analyze(head.files, [], head.availablePaths)
  );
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
  if (!payload?.hasNewIssues || !String(payload.body ?? '').trim()) {
    console.log('RepoRelief PR upkeep: no new findings; skipping PR comment.');
    return;
  }
  const token = options.token || process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  const repository = options.repository || process.env.GITHUB_REPOSITORY;
  const prNumber = options['pr-number'] || process.env.PR_NUMBER || (await readPrNumber());
  if (!token) throw new Error('A GitHub token is required (--token or GITHUB_TOKEN).');
  if (!repository) throw new Error('A repository is required (--repository or GITHUB_REPOSITORY).');
  if (!prNumber) throw new Error('A pull request number is required (--pr-number, PR_NUMBER or GITHUB_EVENT_PATH).');
  const result = await postStickyComment({
    token, repository, prNumber, body: String(payload.body),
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
