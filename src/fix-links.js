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
    .filter(path => basename(path) === basename(target))
    .map(path => ({ path, steps: distance(folders(target), folders(path)) }));
  const nearest = Math.min(...ranked.map(candidate => candidate.steps));
  return ranked.filter(candidate => candidate.steps === nearest).map(candidate => candidate.path).sort();
}

function relink(source, path, destination) {
  const from = folders(source);
  const to = path.split('/');
  while (from.length && to.length > 1 && from[0] === to[0]) { from.shift(); to.shift(); }
  const relative = [...from.map(() => '..'), ...to].join('/')
    .replace(/[\s%#?:<>()\\`"']/g, char => char.charCodeAt(0) < 128
      ? `%${char.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`
      : encodeURIComponent(char));
  const [old] = destination.split(/[?#]/);
  const start = old.startsWith('./') && !from.length ? './' : '';
  const end = old.endsWith('/') ? '/' : '';
  return start + relative + end + destination.slice(old.length);
}

// files: { path: text }. Returns the edits per file and the links that have no single best match.
export function suggestLinkFixes(files, availablePaths) {
  const edits = new Map();
  const unresolved = [];
  for (const { source, line, destination, target, at } of missingMarkdownLinks(Object.entries(files), availablePaths)) {
    const matches = closest(target, availablePaths);
    if (matches.length !== 1) { unresolved.push({ source, line, destination, matches }); continue; }
    if (!edits.has(source)) edits.set(source, new Map());
    // Several reference links can share one definition, which is edited once.
    edits.get(source).set(`${at.line}:${at.start}`, { ...at, replacement: relink(source, matches[0], destination) });
  }
  const fixes = [...edits].map(([path, byPosition]) => {
    const before = files[path].split('\n');
    const after = [...before];
    const changes = [...byPosition.values()].sort((a, b) => b.start - a.start);
    for (const { line, start, end, replacement } of changes) {
      after[line - 1] = after[line - 1].slice(0, start) + replacement + after[line - 1].slice(end);
    }
    return { path, links: changes.length, before: files[path], after: after.join('\n') };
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
  const tab = path.includes(' ') ? '\t' : '';
  let diff = `--- a/${path}${tab}\n+++ b/${path}${tab}\n`;
  for (const { start, end } of hunks) {
    diff += `@@ -${start + 1},${end - start} +${start + 1},${end - start} @@\n`;
    for (let index = start; index < end; index++) {
      if (old[index] === updated[index]) diff += row(' ', old[index], index);
      else diff += row('-', old[index], index) + row('+', updated[index], index);
    }
  }
  return diff;
}
