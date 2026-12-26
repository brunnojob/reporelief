import { chmod, lstat, mkdtemp, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { missingMarkdownLinks } from './markdown-links.js';

const CONTEXT = 3;
const basename = path => path.slice(path.lastIndexOf('/') + 1).toLowerCase();
const folders = path => path.split('/').slice(0, -1);

// Steps from one directory to the other through their closest shared parent.
function distance(from, to) {
  let shared = 0;
  while (shared < from.length && shared < to.length && from[shared] === to[shared]) shared++;
  return from.length + to.length - 2 * shared;
}

// Paths with the missing target's name, closest to where the link expected it. More than one is a tie.
function closest(target, availablePaths) {
  const ranked = availablePaths
    .map(path => ({ path, steps: distance(folders(target), folders(path)) }));
  const nearest = Math.min(...ranked.map(candidate => candidate.steps));
  return ranked.filter(candidate => candidate.steps === nearest).map(candidate => candidate.path).sort();
}

function relink(source, path, destination) {
  const from = folders(source);
  const to = path.split('/');
  while (from.length && to.length > 1 && from[0] === to[0]) { from.shift(); to.shift(); }
  const relative = [...from.map(() => '..'), ...to]
    .map(part => encodeURIComponent(part).replace(/[!'()*]/g, char =>
      '%' + char.charCodeAt(0).toString(16).toUpperCase()))
    .join('/');
  const [old] = destination.split(/[?#]/);
  const start = old.startsWith('./') && !from.length ? './' : '';
  const end = old.endsWith('/') ? '/' : '';
  return start + relative + end + destination.slice(old.length);
}

// files: { path: text }. Returns the edits per file and the links that have no single best match.
export function suggestLinkFixes(files, availablePaths, { directories = new Set(), ignored = () => false } = {}) {
  const edits = new Map();
  const unresolved = [];
  const pathsByName = new Map();
  for (const path of availablePaths) {
    const name = basename(path);
    if (!pathsByName.has(name)) pathsByName.set(name, []);
    pathsByName.get(name).push(path);
  }
  for (const { source, line, destination, target, at } of missingMarkdownLinks(
    Object.entries(files), availablePaths, { positions: true }
  )) {
    if (ignored(target)) continue;
    const candidates = pathsByName.get(basename(target)) ?? [];
    const directoryLink = destination.split(/[?#]/, 1)[0].endsWith('/');
    const matches = closest(target, directoryLink ? candidates.filter(path => directories.has(path)) : candidates);
    if (matches.length !== 1) { unresolved.push({ source, line, destination, matches }); continue; }
    if (!edits.has(source)) edits.set(source, new Map());
    // Several reference links can share one definition, which is edited once.
    edits.get(source).set(`${at.line}:${at.start}`, { ...at, replacement: relink(source, matches[0], destination) });
  }
  const fixes = [...edits].map(([path, byPosition]) => {
    const after = files[path].split(/(\r\n|\n|\r)/);
    const changes = [...byPosition.values()].sort((a, b) => b.start - a.start);
    for (const { line, start, end, replacement } of changes) {
      const index = (line - 1) * 2;
      after[index] = after[index].slice(0, start) + replacement + after[index].slice(end);
    }
    return { path, links: changes.length, before: files[path], after: after.join('') };
  });
  return { fixes, unresolved };
}

// Unified diff for a fix. Lines are only replaced, so both sides have the same line numbers.
export function unifiedDiff({ path, before, after }) {
  const [old, updated] = [before.split('\n'), after.split('\n')];
  const lastHasNewline = old.at(-1) === '';
  if (lastHasNewline) { old.pop(); updated.pop(); }
  const changed = old.flatMap((line, index) => line === updated[index] ? [] : [index]);
  const hunks = [];
  for (const index of changed) {
    const start = Math.max(0, index - CONTEXT);
    const end = Math.min(old.length, index + CONTEXT + 1);
    if (hunks.length && start <= hunks.at(-1).end) hunks.at(-1).end = end;
    else hunks.push({ start, end });
  }
  const row = (sign, line, index) =>
    `${sign}${line}\n${index === old.length - 1 && !lastHasNewline ? '\\ No newline at end of file\n' : ''}`;
  function patchPath(prefix) {
    const label = prefix + '/' + path;
    if (/[\x00-\x1f\x7f"\\]/.test(label)) {
      const quoted = label.replace(/[\x00-\x1f\x7f"\\]/g, char =>
        '\\' + (char === '"' || char === '\\' ? char : char.charCodeAt(0).toString(8).padStart(3, '0')));
      return '"' + quoted + '"';
    }
    return label + (path.includes(' ') ? '\t' : '');
  }
  let diff = '--- ' + patchPath('a') + '\n+++ ' + patchPath('b') + '\n';
  for (const { start, end } of hunks) {
    diff += `@@ -${start + 1},${end - start} +${start + 1},${end - start} @@\n`;
    for (let index = start; index < end; index++) {
      if (old[index] === updated[index]) diff += row(' ', old[index], index);
      else diff += row('-', old[index], index) + row('+', updated[index], index);
    }
  }
  return diff;
}

// Replace via a sibling temporary file so a failed write leaves the original intact.
export async function writeLinkFix(root, fix) {
  const path = join(root, fix.path);
  const expected = Buffer.from(fix.before);
  const unchanged = async () => {
    const info = await lstat(path);
    if (!info.isFile() || await realpath(path) !== path || !(await readFile(path)).equals(expected)) return;
    return info;
  };

  const original = await unchanged();
  if (!original) return false;
  const directory = await mkdtemp(join(dirname(path), '.reporelief-'));
  try {
    const temporary = join(directory, 'updated');
    await writeFile(temporary, fix.after, { mode: 0o600 });
    await chmod(temporary, original.mode & 0o777);
    const current = await unchanged();
    if (!current || current.dev !== original.dev || current.ino !== original.ino || current.mode !== original.mode) return false;
    await rename(temporary, path);
    return true;
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
