import { configName, ignoreFileName, matchesPart, parseConfig, parseIgnoreFile } from './config.js';
import { undocumentedEnvKeys } from './env-keys.js';
import { duplicateJsonKeys } from './json-keys.js';
import { fenceProblems } from './markdown-fences.js';
import { emptyLinks, githubSlug, leakedCodePaths, leakedLocalPaths, markdownWorkflowBadgeUrls, missingMarkdownLinks, orphanedDocs, placeholderSlug, staleInlineCodePaths } from './markdown-links.js';
import { unversionedSetups } from './setup-versions.js';
import { placeholderDocs, staleCopyrights, staleVersions } from './stale-text.js';
import { missingWorkflowConcurrency, outdatedActions } from './workflow-actions.js';

const sourcePattern =
  /\.(?:[cm]?[jt]sx?|py|go|rs|java|cs|cpp|c|h|rb|php|swift|kt)$/i;

// Hide non-code text before matching braces. Keep offsets and line endings for evidence.
const stringsAndComments = /"(?:\\[\s\S]|[^"\\\r\n])*"|'(?:\\[\s\S]|[^'\\\r\n])*'|`(?:\\[\s\S]|[^`\\])*`|\/\/[^\r\n]*|\/\*[\s\S]*?\*\//g;
// After an expression introducer, a slash can open a regex literal containing quotes or braces.
const regexLiteral = /(?:[=(:,!?]|\b(?:return|throw|case)\b)\s*\/(?![*/])(?:\\[^\r\n]|\[(?:\\[^\r\n]|[^\]\\\r\n])*\]|[^/\\[\r\n])+\/[a-z]*/;
const jsTextTokens = new RegExp(stringsAndComments.source + '|' + regexLiteral.source, 'g');
const generatedPath = /(?:^|\/)(?:dist|build|vendor|generated|__generated__|fixtures?|__fixtures__)\/|\.min\.[cm]?js$/i;
// Directory names that usually hold scratch, temporary or archived output.
const scratchName = /^(?:tmp|temp|logs?|backups?|old)$/i;
// A placeholder file such as .gitkeep or __init__.py keeps an empty directory on purpose.
const markerFile = /^(?:\.[^/]*|__init__\.py|py\.typed)$/;

// Scripts are recognized from their path, their content and, in the CLI, their file mode.
const shellScriptPattern = /\.(?:sh|bash|zsh|ksh|dash)$/i;
const scriptExtension = /\.(?:[cm]?[jt]sx?|py|rb|pl|php|sh|bash|zsh|ksh|dash)$/i;
const interpreterLines = new Map([
  ['js', '#!/usr/bin/env node'], ['mjs', '#!/usr/bin/env node'], ['cjs', '#!/usr/bin/env node'],
  ['py', '#!/usr/bin/env python3'], ['rb', '#!/usr/bin/env ruby'], ['pl', '#!/usr/bin/env perl'],
  ['sh', '#!/bin/sh'], ['ksh', '#!/usr/bin/env ksh'], ['dash', '#!/usr/bin/env dash'],
  ['php', '#!/usr/bin/env php'], ['bash', '#!/usr/bin/env bash'], ['zsh', '#!/usr/bin/env zsh']
]);

function interpreterLine(path) {
  const dot = path.lastIndexOf('.');
  return dot > path.lastIndexOf('/') ? interpreterLines.get(path.slice(dot + 1).toLowerCase()) : undefined;
}

function emptyCatchLines(path, content) {
  if (!content.includes('catch') || !/\.(?:[cm]?[jt]s|[jt]sx)$/i.test(path) || generatedPath.test(path) || /@generated\b/.test(content.slice(0, 500))) return [];

  const code = content.replace(jsTextTokens, token => token.replace(/[^\r\n]/g, ' '));
  const emptyHandler = /\s*catch\s*(?:\([^()]*\)\s*)?\{(\s*)\}/y;
  const braces = [];
  const lines = [];
  let line = 1;
  let cursor = 0;
  for (const token of code.matchAll(/\btry\s*\{|[{}]/g)) {
    if (token[0] !== '}') {
      braces.push(token[0] !== '{');
      continue;
    }
    if (!braces.pop()) continue;
    emptyHandler.lastIndex = token.index + 1;
    const handler = emptyHandler.exec(code);
    if (!handler) continue;
    // Comments and string statements inside the handler count as intentional content.
    const end = emptyHandler.lastIndex - 1;
    if (/\S/.test(content.slice(end - handler[1].length, end))) continue;

    const offset = handler.index + handler[0].indexOf('catch');
    line += (content.slice(cursor, offset).match(/\r\n|[\r\n]/g) || []).length;
    cursor = offset;
    lines.push(line);
  }
  return lines;
}

const testPattern =
  /(?:^|\/)(?:tests?|__tests__|specs?|__specs__)(?:\/|$)|(?:^|\/)(?:test|spec)[._-][^/]+$|[._-](?:test|spec)\.[^/]+$|(?:Tests?|Specs?)\.[^/]+$/;

const conventionalDirectory =
  /^(?:src|lib|app|tests?|__tests__|specs?|__specs__)$/;

const normalizePath = path =>
  path
    .replaceAll('\\', '/')
    .replace(/^(?:\.\/)+/, '')
    .replace(/\/+/g, '/');

function stem(path) {
  return path
    .split('/')
    .at(-1)
    .replace(/\.[^.]+$/, '')
    .replace(/^(?:test|spec)[._-]+/i, '')
    .replace(/[._-](?:test|spec)$/i, '')
    .replace(/(?:Tests?|Specs?)$/, '');
}

/**
 * Match conventional source/test layouts while retaining feature directories.
 *
 * src/auth/user.ts           -> auth/user
 * tests/auth/user.spec.ts    -> auth/user
 * tests/billing/user.test.ts -> billing/user
 */
function moduleKey(path) {
  const parts = path.split('/');
  parts.pop();

  const directory = parts
    .join('/')
    .replace(/^src\/(?:main|test)\/(?:java|kotlin)(?:\/|$)/, '')
    .split('/')
    .filter(part => part && !conventionalDirectory.test(part))
    .join('/');

  return `${directory}/${stem(path)}`;
}

function indexTests(tests) {
  const index = new Map();

  for (const path of tests) {
    const key = moduleKey(path);
    const matches = index.get(key);

    if (matches) matches.push(path);
    else index.set(key, [path]);
  }

  return index;
}

// Count the lines of a file that end in CRLF and in LF only.
function countLineEndings(content) {
  let crlf = 0, lf = 0;
  for (let i = content.indexOf('\n'); i !== -1; i = content.indexOf('\n', i + 1)) {
    if (content[i - 1] === '\r') crlf++;
    else lf++;
  }
  return { crlf, lf };
}

// Count lines indented with leading tabs vs. two or more leading spaces,
// ignoring blank lines and aligned block-comment continuations (" * ...").
function countIndentation(content) {
  let tabs = 0, spaces = 0, first = 0, line = 1;
  let i = 0;
  while (i < content.length) {
    let end = content.indexOf('\n', i);
    if (end === -1) end = content.length;
    const lineEnd = end > i && content[end - 1] === '\r' ? end - 1 : end;
    let p = i;
    let hasTab = false, spaceCount = 0;
    while (p < lineEnd && (content[p] === '\t' || content[p] === ' ')) {
      if (content[p] === '\t') hasTab = true;
      else spaceCount++;
      p++;
    }
    if (p < lineEnd && content[p] !== '*') {
      if (hasTab) {
        tabs++;
        if (!first && spaces) first = line;
      } else if (spaceCount >= 2) {
        spaces++;
        if (!first && tabs) first = line;
      }
    }
    line++;
    i = end + 1;
  }
  return { tabs, spaces, first };
}

// Count non-empty lines ending in spaces or tabs, and the first line number.
function countTrailingWhitespace(content, markdown) {
  let count = 0, first = 0, line = 1;
  for (let start = 0; start < content.length; line++) {
    const end = content.indexOf('\n', start);
    const stop = end === -1 ? content.length : end;
    let last = stop;
    if (end !== -1 && last > start && content[last - 1] === '\r') last--;
    let i = last;
    while (i > start && (content[i - 1] === ' ' || content[i - 1] === '\t')) i--;
    // Two trailing spaces after text encode a Markdown hard line break.
    const hardBreak = markdown && i > start && last - i >= 2 && /^ +$/.test(content.slice(i, last));
    if (i < last && !hardBreak) {
      count++;
      if (!first) first = line;
    }
    if (end === -1) break;
    start = end + 1;
  }
  return { count, first };
}

// Analyze simple shell commands only. Quoted arguments stay in their segment.
function scriptPathCandidates(command) {
  const parts = command.match(/"[^"$`\\\n]*"|'[^'\n]*'|&&|\|\||[;|]|[\w.@%+=:/-]+|[ \t]+|[\s\S]/g) ?? [];
  let words = [];
  let adjacent = false;
  const candidates = new Set();
  for (const part of [...parts, ';']) {
    if (/^[ \t]+$/.test(part)) { adjacent = false; continue; }
    if ([';', '&&', '||', '|'].includes(part)) {
      const index = words.findIndex(word => !/^[A-Za-z_]\w*=/.test(word));
      const program = words[index];
      if (['cd', 'pushd', 'popd', 'source', '.', 'eval'].includes(program)) break;
      if (program && /^\.\.?\//.test(program)) candidates.add(program);
      if (['node', 'node.exe', 'nodejs'].includes(program)) {
        let offset = index + 1;
        while (['--test', '--no-warnings', '--enable-source-maps'].includes(words[offset])) offset++;
        if (words[offset] === '--') offset++;
        const target = words[offset];
        if (target && !target.startsWith('-') && (target.includes('/') || /\.[\w]+$/.test(target))) {
          candidates.add(target);
        }
      }
      words = [];
      adjacent = false;
    } else if (/^[\w.@%+=:/-]+$/.test(part) || /^("[^"]*"|'[^']*')$/.test(part)) {
      if (adjacent) return [];
      adjacent = true;
      words.push(/^["']/.test(part) ? part.slice(1, -1) : part);
    } else {
      // An expansion, redirection, comment or other shell syntax needs a shell parser.
      return [];
    }
  }
  return [...candidates].filter(path => !/^[~/]|[$`*?{}%\[\]]/.test(path));
}

// Resolve a script path against the directory of its package.json; null if it leaves the scan root.
function resolveScriptPath(packagePath, target) {
  const parts = packagePath.split('/').slice(0, -1);
  for (const part of target.replaceAll('\\', '/').split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') {
      if (!parts.length) return null;
      parts.pop();
    } else {
      parts.push(part);
    }
  }
  return parts.join('/');
}

function parseManifest(content) {
  try {
    const manifest = JSON.parse(content.replace(/^\uFEFF/, ''));
    return manifest && typeof manifest === 'object' && !Array.isArray(manifest) ? manifest : null;
  } catch { return null; }
}

// Distinctive sentences of common license texts, checked in order on text with
// collapsed whitespace. A text that matches none of them is not compared.
const licenseTexts = [
  ['AGPL-3.0', /GNU AFFERO GENERAL PUBLIC LICENSE Version 3\b/i],
  ['LGPL-3.0', /GNU LESSER GENERAL PUBLIC LICENSE Version 3\b/i],
  ['LGPL-2.1', /GNU LESSER GENERAL PUBLIC LICENSE Version 2\.1\b/i],
  ['GPL-3.0', /GNU GENERAL PUBLIC LICENSE Version 3\b/i],
  ['GPL-2.0', /GNU GENERAL PUBLIC LICENSE Version 2\b/i],
  ['Apache-2.0', /Apache License,? Version 2\.0\b/i],
  ['MPL-2.0', /Mozilla Public License,? Version 2\.0\b/i],
  ['Unlicense', /This is free and unencumbered software released into the public domain/i],
  ['MIT', /Permission is hereby granted, free of charge, to any person obtaining a copy.*The above copyright notice and this permission notice shall be included/i],
  ['ISC', /Permission to use, copy, modify, and(?:\/or)? distribute this software for any purpose with or without fee is hereby granted, provided that the above copyright notice/i],
  ['0BSD', /Permission to use, copy, modify, and(?:\/or)? distribute this software for any purpose with or without fee is hereby granted/i],
  ['BSD-3-Clause', /Redistribution and use in source and binary forms, with or without modification, are permitted.*Neither the name/i],
  ['BSD-2-Clause', /Redistribution and use in source and binary forms, with or without modification, are permitted/i]
];
function identifyLicense(text) {
  const normalized = text.replace(/\s+/g, ' ');
  return licenseTexts.find(([, pattern]) => pattern.test(normalized))?.[0];
}
// Compare spellings such as "Apache 2.0", "GPLv3" and "GPL-3.0-or-later" by family and version.
const licenseKey = id => id.toUpperCase().replace(/-ONLY$|-OR-LATER$|\+$/, '').replace(/\bLICEN[CS]E\b/g, '')
  .replace(/[^A-Z0-9.]/g, '').replace(/V(?=\d)/g, '').replace(/\.0(?=$|[A-Z])/g, '');

// The license a package.json names, or null when it cannot be compared with one text.
function declaredLicense(manifest) {
  const value = typeof manifest.license === 'string' ? manifest.license
    : typeof manifest.license?.type === 'string' ? manifest.license.type : null;
  if (!value || /\s(?:OR|AND|WITH)\s|[()]|^UNLICENSED$|^SEE LICEN[CS]E IN\b/i.test(value.trim())) return null;
  // A family without a version, such as "BSD" or "GPL", does not name one text.
  return /^(?:A?GPL|LGPL|BSD|MPL|APACHE)$/.test(licenseKey(value)) ? null : value.trim();
}
// A marker that names #123, a KEY-123 ticket or an issues/123 URL is already tracked.
// Encodings and algorithms such as UTF-8 or SHA-256 look like keys but are not tickets.
const issueReference = /(?<![\w&])#\d+\b|\/issues\/\d+\b|\b(?!(?:UTF|UCS|ISO|SHA|AES|RSA|MD|ES|ECMA|HTTP|TLS|SSL|IPV)-)[A-Z][A-Z0-9]+-\d+\b/;

const nodeVersionFiles = ['.nvmrc', '.node-version', '.tool-versions', 'package.json'];
const pythonVersionFiles = ['.python-version', '.tool-versions', 'pyproject.toml', 'setup.cfg', 'setup.py'];
const toolVersionsFile = /(?:^|\/)\.tool-versions$/;
const packageLockfiles = new Set(['package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', 'bun.lockb', 'bun.lock']);

// Look for a runtime version next to a manifest and in the directories above it,
// so a workspace root covers its packages. A listed file that was not read counts as declared.
function declaresVersion(manifestPath, versionFiles, names) {
  const parts = manifestPath.split('/').slice(0, -1);
  for (;;) {
    if (names.some(name => versionFiles.has([...parts, name].join('/')))) return true;
    if (!parts.length) return false;
    parts.pop();
  }
}

// An asdf or mise .tool-versions file pins one runtime per line, as in "nodejs 22.0.0".
// Only a line that names the runtime and a version declares that runtime.
function declaresTool(content, tools) {
  return content.split(/\r\n|\n|\r/).some(line => {
    const [tool, ...versions] = line.replace(/#.*/, '').trim().split(/\s+/);
    return tools.includes(tool) && versions.some(Boolean);
  });
}

// Read the two facts needed from a pyproject.toml: does it describe a project, and for which Python?
// A file that only configures tools, such as [tool.ruff], does not describe a project.
function readPyproject(text) {
  let table = '';
  let project = false;
  let version = false;
  for (const line of text.split('\n')) {
    const header = /^\s*\[([^[\]]+)\]\s*(?:#.*)?$/.exec(line);
    if (header) {
      table = header[1].trim();
      if (/^(?:project|build-system|tool\.poetry)$/.test(table)) project = true;
    } else if (table === 'project') {
      version ||= /^\s*requires-python\s*=\s*["']\s*[^\s"']/.test(line);
    } else if (table === 'tool.poetry.dependencies') {
      version ||= /^\s*python\s*=\s*(?:\{.*\bversion\s*=\s*)?["']\s*[^\s"']/.test(line);
    }
  }
  return { project, version };
}

// setup.cfg declares the setting in [options]. Keep empty values on their own line.
function declaresSetupVersion(name, content) {
  if (name === 'setup.py') {
    return content.split('\n').some(line =>
      /^[^#\n]*\bpython_requires[ \t]*=[ \t]*(?:["'][ \t]*[^"'\s]|[A-Za-z_]\w*)/.test(line));
  }
  let options = false;
  for (const line of content.split('\n')) {
    const section = /^\s*\[([^\]]+)\]/.exec(line);
    if (section) options = section[1].trim().toLowerCase() === 'options';
    else if (options && /^[ \t]*python_requires[ \t]*=[ \t]*[^#;\s]/.test(line)) return true;
  }
  return false;
}

const dependencySections = ['dependencies', 'devDependencies'];

function duplicateDependencies(manifest, content) {
  const sectionsByPkg = new Map();
  for (const section of dependencySections) {
    const map = manifest[section];
    if (!map || typeof map !== 'object' || Array.isArray(map)) continue;
    for (const pkg of Object.keys(map)) {
      if (!sectionsByPkg.has(pkg)) sectionsByPkg.set(pkg, []);
      sectionsByPkg.get(pkg).push(section);
    }
  }
  const duplicates = [];
  for (const [pkg, sections] of sectionsByPkg) {
    if (sections.length > 1) duplicates.push({ pkg, sections });
  }
  if (!duplicates.length) return [];

  const sectionLine = new Map();
  let activeSection = null;
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const text = lines[i];
    const secMatch = /^\s*"(dependencies|devDependencies)"\s*:\s*\{/.exec(text);
    if (secMatch) { activeSection = secMatch[1]; continue; }
    if (activeSection && /^\s*\}/.test(text)) { activeSection = null; continue; }
    if (activeSection) {
      const pkgMatch = /^\s*"([^"\\]*(?:\\.[^"\\]*)*)"\s*:/.exec(text);
      if (pkgMatch) {
        let pkg;
        try { pkg = JSON.parse(`"${pkgMatch[1]}"`); } catch { pkg = pkgMatch[1]; }
        if (!sectionLine.has(pkg)) sectionLine.set(pkg, i + 1);
      }
    }
  }
  return duplicates.map(({ pkg, sections }) => ({ pkg, sections, line: sectionLine.get(pkg) ?? 0 }));
}

// Two script names running the same command is usually a leftover from a rename or a copy.
function duplicateScripts(scripts) {
  const namesByCommand = new Map();
  for (const [name, command] of Object.entries(scripts)) {
    const value = typeof command === 'string' ? command.trim() : '';
    if (!value) continue;
    if (!namesByCommand.has(value)) namesByCommand.set(value, []);
    namesByCommand.get(value).push(name);
  }
  return [...namesByCommand].filter(([, names]) => names.length > 1);
}

export function analyze(
  files,
  changed = [],
  availablePaths = Object.keys(files),
  renames = new Map(),
  config = parseConfig(files[configName], parseIgnoreFile(files[ignoreFileName])),
  // The copyright check needs the year from the caller, so equal input gives an equal report.
  // Sizes maps paths to bytes, including files that are not read as text.
  { includeLocations = false, currentYear, scoped = false, sizes = new Map(), directories = new Set(), executables = new Set() } = {}
) {
  const entries = Object.entries(files).map(([path, content]) => [
    normalizePath(path),
    content
  ]).filter(([path]) => !config.ignored(path));

  // The shared report normalizes paths for Windows-style input. SARIF
  // artifact URIs must instead name the exact scanned file (a POSIX filename
  // may contain a literal backslash). A normalized collision is ambiguous.
  const artifactPaths = new Map();
  if (includeLocations) {
    for (const original of new Set([...Object.keys(files), ...sizes.keys(), ...availablePaths])) {
      const normalized = normalizePath(original);
      if (config.ignored(normalized)) continue;
      const safe = original.split('/').every(part => part && part !== '.' && part !== '..');
      artifactPaths.set(normalized, safe && !artifactPaths.has(normalized) ? original : null);
    }
  }

  const inventory = [...new Set(availablePaths.map(normalizePath).filter(path => !config.ignored(path)))];
  const paths = scoped ? inventory : entries.map(([path]) => path);
  const codeEntries = entries.filter(([path]) => sourcePattern.test(path));
  const tests = new Set(paths.filter(path => sourcePattern.test(path) &&
    (testPattern.test(path) || config.mappings.some(mapping => mapping.test.test(path)))));
  const sources = codeEntries.filter(([path]) => !tests.has(path));
  const testsByModule = indexTests([...tests].filter(path => testPattern.test(path)));
  const testsFor = path => [
    ...(testsByModule.get(moduleKey(path)) ?? []),
    ...config.mappings.map(mapping => mapping.related(path)).filter(test => tests.has(test))
  ];

  const findings = [];

  const add = (id, priority, title, evidence, action, locations = []) => {
    priority = config.severity[id.split(':', 1)[0]] ?? priority;
    if (priority !== 'off') findings.push({
      id, priority, title, evidence, action,
      ...(includeLocations ? { locations: locations.map(location => {
        const path = artifactPaths.get(location.path);
        return path ? { ...location, path } : null;
      }) } : {})
    });
  };

  const linkReviews = [];
  const known = new Set(inventory);
  const knownDirs = new Set();
  for (const item of known) {
    for (let i = item.indexOf('/'); i !== -1; i = item.indexOf('/', i + 1)) knownDirs.add(item.slice(0, i));
  }
  const changedSet = new Set(changed.map(normalizePath).filter(path => !config.ignored(path)));
  const links = [];
  for (const link of missingMarkdownLinks(entries, inventory, { anchors: true, onLink: link => links.push(link) })) {
    if (link.anchor) {
      add(
        `docs.anchor:${link.source}:${link.line}:${link.target}#${link.anchor}`,
        'medium',
        'Repair a broken Markdown heading link',
        [`${link.source}:${link.line}: ${link.destination} -> ${link.target}#${link.anchor}`],
        'Point the link at a current heading or restore the old one. Anchors are matched against GitHub-style heading slugs and HTML ids.',
        [{ path: link.source, line: link.line }]
      );
      continue;
    }
    if (config.ignored(link.target) || config.severity['docs.link'] === 'off') continue;
    const candidate = renames.get(link.target);
    const suggestion = known.has(candidate) ? candidate : undefined;
    const evidence = `${link.source}:${link.line}: ${link.destination} -> ${link.target}`;
    if (suggestion || changedSet.has(link.source) || changedSet.has(link.target)) {
      linkReviews.push(`Missing from inventory: ${evidence}` +
        (suggestion ? `. Git rename suggestion: ${suggestion}` : ''));
    }
    add(
      `docs.link:${link.source}:${link.line}:${link.target}`,
      'medium',
      'Repair a missing local Markdown target',
      [evidence],
      suggestion
        ? `Git rename suggestion: ${suggestion} (repository path). Verify before updating the link.`
        : 'Restore the target or update the link relative to the source file directory. Only local path existence is checked.',
      [{ path: link.source, line: link.line }]
    );
  }

  for (const { path, line, link, problem } of emptyLinks(entries)) {
    add(
      `docs.empty-link:${path}:${line}:${link}`,
      'medium',
      'Complete an unfinished Markdown link',
      [`${path}:${line}: ${link} ${problem}`],
      'Add the missing text or the real URL, or remove the link.',
      [{ path, line }]
    );
  }

  for (const { source, line, path } of staleInlineCodePaths(entries, inventory)) {
    add(
      `docs.stale-path:${source}:${line}:${path}`,
      'low',
      'Update a path in inline code that no longer exists',
      [`${source}:${line}: ${path}`],
      'Point the documentation at the current file, or remove the reference. Paths are read from the repository root and only local existence is checked.',
      [{ path: source, line }]
    );
  }

  const orphans = scoped ? [] : orphanedDocs(entries, links);
  if (orphans.length) {
    add(
      'docs.orphan',
      'low',
      'Review docs that no other page links to',
      orphans,
      'Link each page from the README or a related page, or remove it if it is outdated. Navigation files of documentation sites are not read.',
      orphans.map(path => ({ path }))
    );
  }

  for (const { path, line, fence, expected, found } of fenceProblems(entries)) {
    if (fence) {
      add(
        `docs.fence:${path}:${line}`,
        'medium',
        'Close a Markdown code block',
        [`${path}:${line}: ${fence} is never closed`],
        'Add the closing fence. If this block looks complete, check the fences above it: a missing one shifts all that follow.',
        [{ path, line }]
      );
    } else {
      add(
        `docs.json:${path}:${line}`,
        'low',
        'Fix invalid JSON in a Markdown code block',
        [`${path}:${line}: expected ${expected} but found ${found}`],
        'Correct the snippet so it can be copied. Use another language tag if it is not meant to be JSON.',
        [{ path, line }]
      );
    }
  }

  for (const { path, line, range } of staleCopyrights(entries, currentYear)) {
    add(
      `docs.copyright:${path}:${line}`,
      'low',
      'Review an outdated copyright year range',
      [`${path}:${line}: ${range}`],
      'If the project was changed after that year, extend the range. An older range is still valid for older work.',
      [{ path, line }]
    );
  }

  const versionIds = new Set();
  for (const { path, line, found, version } of staleVersions(entries)) {
    // The same example may be twice on one line.
    const id = `docs.version:${path}:${line}:${found}`;
    if (versionIds.has(id)) continue;
    versionIds.add(id);
    add(
      id,
      'low',
      'Update an outdated version in the docs',
      [`${path}:${line}: ${found} -> ${version}`],
      'Use the version from package.json, or leave the version out so the example does not go stale.',
      [{ path, line }]
    );
  }

  for (const { path, missing } of undocumentedEnvKeys(entries, sources)) {
    add(
      `docs.env-example:${path}`,
      'low',
      'Document environment variables in .env.example',
      missing.map(item => `${item.path}:${item.line}: ${item.key} is not in ${path}`),
      'Add each variable with an empty or example value, never a real secret. Comment out the optional ones.',
      missing.map(item => ({ path: item.path, line: item.line }))
    );
  }

  for (const leak of leakedLocalPaths(entries)) {
    add(
      `docs.local-paths:${leak.source}:${leak.line}:${leak.snippet}`,
      'medium',
      'Remove leaked local filesystem path from documentation',
      [`${leak.source}:${leak.line}: ${leak.snippet}`],
      'Replace personal absolute local paths with repository-relative paths or explicit placeholders.',
      [{ path: leak.source, line: leak.line }]
    );
  }

  for (const item of placeholderDocs(entries)) {
    add(
      `docs.placeholder:${item.path}:${item.line}`,
      'low',
      'Replace placeholder text left in documentation',
      [`${item.path}:${item.line}: ${item.phrase}`],
      'Finish the section or remove the placeholder text before publishing.',
      [{ path: item.path, line: item.line }]
    );
  }

  for (const leak of leakedCodePaths(entries)) {
    add(
      `files.local-paths:${leak.source}:${leak.line}:${leak.snippet}`,
      'medium',
      'Remove a hardcoded personal path from code or configuration',
      [`${leak.source}:${leak.line}: ${leak.snippet}`],
      'Use a repository-relative path, an environment variable or an explicit placeholder so the file works on another machine.',
      [{ path: leak.source, line: leak.line }]
    );
  }

  const readme = entries.find(([path]) =>
    /^readme(?:\.md|\.rst|\.txt)?$/i.test(path)
  );

  if (!paths.some(path => /^readme(?:\.md|\.rst|\.txt)?$/i.test(path))) {
    add(
      'docs.readme',
      'high',
      'Add a project entry point',
      ['No root README found'],
      'Document purpose, setup, one runnable example and the test command.'
    );
  } else if (readme) {
    const sections = [
      ['setup', /install|setup|getting started|quick.?start/i],
      ['testing', /test|verification/i],
      ['usage', /usage|example|how to use/i]
    ];

    for (const [section, pattern] of sections) {
      if (!pattern.test(readme[1])) {
        add(
          `docs.${section}`,
          'medium',
          `Document ${section}`,
          [readme[0]],
          `Add a ${section} section with commands verified by a maintainer.`,
          [{ path: readme[0] }]
        );
      }
    }
  }

  if (!paths.some(path => /^\.github\/workflows\/[^/]+\.ya?ml$/.test(path))) {
    add(
      'ci.missing',
      'high',
      'Make checks repeatable',
      ['No GitHub Actions workflow found'],
      'Add CI that runs the actual project checks on pushes and pull requests.'
    );
  }

  for (const { path, name, line } of unversionedSetups(entries, path => known.has(path))) {
    add(
      `ci.setup-version:${path}:${line}`,
      'low',
      'Set a runtime version in the workflow',
      [`${path}:${line}: actions/setup-${name} has no ${name}-version`],
      'Set the version input, or point the version file input at a file in the repository. Without either, the job may use whatever version the runner provides.',
      [{ path, line }]
    );
  }

  for (const { path, uses } of outdatedActions(entries)) {
    add(
      `ci.action-version:${path}`,
      'medium',
      'Update outdated GitHub Actions',
      uses.map(({ line, action, major, since }) => `${path}:${line}: ${action}@v${major} -> v${since}`),
      'These major versions need a Node.js runtime that GitHub has retired. Check each action for its latest major release and read its release notes before updating.',
      uses.map(({ line }) => ({ path, line }))
    );
  }

  for (const { path, line } of missingWorkflowConcurrency(entries)) {
    add(
      `ci.workflow-concurrency:${path}`,
      'low',
      'Add a concurrency group to pull request workflows',
      [`${path}:${line}: pull_request trigger has no concurrency group`],
      'Add a top-level concurrency block with cancel-in-progress: true so new pushes cancel outdated pull request runs.',
      [{ path, line }]
    );
  }

  const manifests = new Map(entries
    .filter(([path]) => /(?:^|\/)package\.json$/.test(path))
    .map(([path, content]) => [path, { content, manifest: parseManifest(content) }]));
  const versionFiles = new Set(inventory.filter(path =>
    /(?:^|\/)(?:package\.json|\.nvmrc|\.node-version|\.tool-versions)$/.test(path) && !directories.has(path) && !knownDirs.has(path)));
  // Check each supplied declaration once, even when many workspace packages share it.
  for (const [path, content] of entries) {
    if (!versionFiles.has(path)) continue;
    if (toolVersionsFile.test(path) && !declaresTool(content, ['nodejs', 'node'])) {
      versionFiles.delete(path);
      continue;
    }
    const version = manifests.has(path) ? manifests.get(path).manifest?.engines?.node : content;
    if (typeof version !== 'string' || !version.trim()) versionFiles.delete(path);
  }
  // Inspect declared commands only. Presence is a readiness hint, not proof that a check passes.
  for (const [path, { content, manifest }] of manifests) {
    if (!manifest) continue;
    const dupDeps = duplicateDependencies(manifest, content);
    if (dupDeps.length) {
      add(
        `ci.npm-duplicate-deps:${path}`,
        'medium',
        'Remove duplicate dependency declarations',
        dupDeps.map(({ pkg, sections }) => `${path}: ${pkg} (${sections.join(', ')})`),
        'Keep each package in a single dependency section (dependencies or devDependencies).',
        dupDeps.map(({ line }) => (line ? { path, line } : { path }))
      );
    }
    const scripts = manifest.scripts && typeof manifest.scripts === 'object' && !Array.isArray(manifest.scripts) ? manifest.scripts : {};
    const script = name => Object.hasOwn(scripts, name) && typeof scripts[name] === 'string' ? scripts[name].trim() : '';
    const test = script('test');
    if (!test || /^echo\s+(?:"Error: no test specified"|'Error: no test specified'|Error: no test specified)(?:\s*&&\s*exit\s+1)?$/.test(test)) {
      add(`ci.npm-test:${path}`, 'medium', 'Review the npm test script',
        [path, test ? 'Default npm test placeholder' : 'No non-empty npm test script'],
        'Define a real test command if applicable. A declared script does not prove test coverage.', [{ path }]);
    }
    if (!script('lint')) {
      add(`ci.npm-lint:${path}`, 'low', 'Consider an npm lint script',
        [path, 'No non-empty npm lint script'], 'Document or define the project lint command if applicable.', [{ path }]);
    }
    if (!script('build')) {
      add(`ci.npm-build:${path}`, 'low', 'Consider an npm build script',
        [path, 'No non-empty npm build script'], 'Document or define the project build command if applicable.', [{ path }]);
    }
    if (!declaresVersion(path, versionFiles, nodeVersionFiles)) {
      add(`ci.node-version:${path}`, 'low', 'Declare the supported Node.js version',
        [path, 'No engines.node, .nvmrc or .node-version'],
        'Set engines.node to the versions the project is tested with, or add a .nvmrc or .node-version file.', [{ path }]);
    }
    const missingTargets = new Map();
    for (const [name, command] of Object.entries(scripts)) {
      if (typeof command !== 'string' || !command.trim()) continue;
      for (const target of scriptPathCandidates(command)) {
        if (/(?:^|\/)node_modules\//.test(target)) continue;
        const resolved = resolveScriptPath(path, target);
        if (!resolved || config.ignored(resolved) || known.has(resolved) || knownDirs.has(resolved) ||
            ['.js', '.json', '.node'].some(ext => known.has(resolved + ext))) continue;
        const names = missingTargets.get(resolved) ?? [];
        names.push(name);
        missingTargets.set(resolved, names);
      }
    }
    for (const [resolved, names] of missingTargets) {
      add(
        `ci.npm-script-path:${path}:${resolved}`,
        'medium',
        'Repair a broken npm script path',
        [path, `${names.map(name => `scripts.${name}`).join(', ')} -> ${resolved}`],
        'Restore the referenced file or update the script to point at an existing relative path.',
        [{ path }]
      );
    }
    const repeated = duplicateScripts(scripts);
    if (repeated.length) {
      add(
        `ci.npm-duplicate-script:${path}`,
        'low',
        'Remove npm scripts that repeat the same command',
        repeated.map(([, names]) => `${path}: ${names.map(name => `scripts.${name}`).join(', ')}`),
        'Keep one name for each command and point the other scripts at it with npm run, or delete the leftover entry.',
        [{ path }]
      );
    }
    // Node and npm resolve these fields from the package folder. An entry in a folder the repository does
    // not have at all is left to the package's build, which usually writes it before publishing.
    const bin = manifest.bin;
    const entryFields = [['main', manifest.main], ['module', manifest.module],
      ...(typeof bin === 'string' ? [['bin', bin]] : bin && typeof bin === 'object' && !Array.isArray(bin)
        ? Object.entries(bin).map(([name, target]) => ['bin.' + name, target]) : [])];
    const built = ['build', 'prepare', 'prepack', 'prepublishOnly'].some(name => script(name));
    const packageDir = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
    const isFile = name => known.has(name) && !directories.has(name) && !knownDirs.has(name);
    const missingEntries = new Map();
    for (const [field, value] of entryFields) {
      const target = typeof value === 'string' ? value.trim() : '';
      if (!target || /^(?:[a-z][a-z\d+.-]*:|[\\/])/i.test(target)) continue;
      const resolved = resolveScriptPath(path, target);
      if (!resolved || (packageDir && !resolved.startsWith(packageDir + '/')) || config.ignored(resolved)) continue;
      if (isFile(resolved)) continue;
      // npm links bin entries literally. Module loaders may also resolve an extension or a directory entry.
      if (field === 'main' || field === 'module') {
        if (['.js', '.json', '.node'].some(ext => isFile(resolved + ext) || isFile(resolved + '/index' + ext)) ||
            isFile(resolved + '/package.json')) continue;
      }
      const folder = resolved.includes('/') ? resolved.slice(0, resolved.lastIndexOf('/')) : '';
      if (built && folder !== packageDir && !knownDirs.has(folder)) continue;
      const fields = missingEntries.get(resolved) ?? [];
      fields.push(field);
      missingEntries.set(resolved, fields);
    }
    for (const [resolved, fields] of missingEntries) {
      add(`ci.npm-entry-path:${path}:${resolved}`, 'medium', 'Repair a broken package entry point',
        [path, `${fields.join(', ')} -> ${resolved}`],
        'Restore the file or point the field at an existing path. A missing entry breaks require, import or the installed command.',
        [{ path }]);
    }
  }

  const pythonVersions = new Set(inventory.filter(path =>
    pythonVersionFiles.includes(path.slice(path.lastIndexOf('/') + 1)) && !directories.has(path) && !knownDirs.has(path)));
  const pythonManifests = new Map();
  for (const [path, content] of entries) {
    const split = path.lastIndexOf('/') + 1;
    const directory = path.slice(0, split);
    const name = path.slice(split);
    const pyproject = name === 'pyproject.toml' ? readPyproject(content) : null;
    // A requirements.txt in a docs folder lists the tools that build the documentation.
    if (pyproject?.project || (name === 'requirements.txt' && !/(?:^|\/)docs?\/$/i.test(directory) && !pythonManifests.has(directory)))
      pythonManifests.set(directory, path);
    if (pythonVersions.has(path) && !(pyproject ? pyproject.version
      : name === '.python-version' ? content.trim()
      : name === '.tool-versions' ? declaresTool(content, ['python'])
      : declaresSetupVersion(name, content))) pythonVersions.delete(path);
  }
  for (const path of pythonManifests.values()) {
    if (declaresVersion(path, pythonVersions, pythonVersionFiles)) continue;
    add(`ci.python-version:${path}`, 'low', 'Declare the supported Python version',
      [path, 'No requires-python, python_requires or .python-version'],
      'Set requires-python in pyproject.toml to the versions the project is tested with, or add a .python-version file.', [{ path }]);
  }

  if (!paths.some(path => /^(?:license|copying)(?:\.[^/]+)?$/i.test(path))) {
    add(
      'license.missing',
      'medium',
      'Clarify reuse permissions',
      ['No root license file found'],
      'Choose and add a license appropriate to the project.'
    );
  }

  // A license field that names another license than the text next to it.
  const parentDirectory = path => path.slice(0, path.lastIndexOf('/') + 1);
  const licensesByDirectory = new Map();
  for (const [path, content] of entries) {
    if (!/(?:^|\/)(?:license|copying)(?:\.[^/]+)?$/i.test(path)) continue;
    const detected = identifyLicense(content);
    if (!detected) continue;
    const directory = parentDirectory(path);
    if (!licensesByDirectory.has(directory)) licensesByDirectory.set(directory, []);
    licensesByDirectory.get(directory).push([path, detected]);
  }
  for (const [path, { content, manifest }] of manifests) {
    const declared = manifest && declaredLicense(manifest);
    if (!declared) continue;
    const texts = licensesByDirectory.get(parentDirectory(path)) ?? [];
    if (!texts.length || texts.some(([, detected]) => licenseKey(detected) === licenseKey(declared))) continue;
    const line = content.split(/\r?\n/).findIndex(text => /^\s*"license"\s*:/.test(text)) + 1;
    add(
      `license.mismatch:${path}`,
      'medium',
      'Align the declared license with the license file',
      [`${path}: "license": "${declared}"`, ...texts.map(([file, detected]) => `${file}: ${detected}`)],
      'Update the license field or the license file so both name the same license. Only common license texts are recognized; review modified texts manually.',
      [line ? { path, line } : { path }]
    );
  }

  // GitHub URLs left from a template, or pointing at another repository than package.json.
  const fieldLine = (content, key) => content.split(/\r?\n/).findIndex(text => /^\s*"(\w+)"\s*:/.exec(text)?.[1] === key) + 1;
  const urlOf = value => typeof value === 'string' ? value : typeof value?.url === 'string' ? value.url : null;
  const slugText = ({ owner, name }) => owner + '/' + name;
  let repositorySlug = null;
  for (const [path, { content, manifest }] of manifests) {
    if (!manifest) continue;
    const repository = urlOf(manifest.repository);
    // npm also accepts the "owner/name" shorthand for a GitHub repository.
    const own = repository && (githubSlug(repository) ?? githubSlug(/^[\w.-]+\/[\w.-]+$/.test(repository.trim()) ? `github:${repository}` : ''));
    for (const [key, url] of [['repository', repository], ['bugs', urlOf(manifest.bugs)], ['homepage', urlOf(manifest.homepage)]]) {
      const slug = url && (key === 'repository' ? own : githubSlug(url));
      if (!slug) continue;
      const line = fieldLine(content, key);
      const other = path === 'package.json' && key !== 'repository' && own && !placeholderSlug(own, { ownerOnly: true }) &&
        slugText(slug).toLowerCase() !== slugText(own).toLowerCase();
      if (placeholderSlug(slug, { ownerOnly: true }) || other) {
        add(`docs.repo-url:${path}:${key}`, 'medium', 'Correct a GitHub repository URL',
          [`${path}: ${key} ${slugText(slug)}`, ...(other ? [`${path}: repository ${own.owner}/${own.name}`] : [])],
          'Point the URL at this repository. A placeholder or another repository usually remains from a template, a fork or a rename.',
          [line ? { path, line } : { path }]);
      }
    }
    if (path === 'package.json' && own && !placeholderSlug(own, { ownerOnly: true })) repositorySlug = own;
  }
  // Compare self-identifying workflow badges in root documentation.
  if (repositorySlug) {
    for (const [path, content] of entries) {
      if (!/^(?:readme|contributing)\.(?:md|markdown)$/i.test(path)) continue;
      const reported = new Set();
      for (const { line, url } of markdownWorkflowBadgeUrls(content)) {
        if (reported.has(line)) continue;
        const slug = githubSlug(url);
        if (!slug || slugText(slug).toLowerCase() === slugText(repositorySlug).toLowerCase()) continue;
        add(`docs.repo-url:${path}:${line}`, 'medium', 'Correct a GitHub repository URL',
          [`${path}:${line}: ${slugText(slug)}`, `package.json: repository ${slugText(repositorySlug)}`],
          'Point the URL at this repository. A placeholder or another repository usually remains from a template, a fork or a rename.',
          [{ path, line }]);
        reported.add(line);
      }
    }
  }

  // Community files are readiness suggestions, not a review of their contents.
  for (const [id, name, action, docsPlacement] of [
    ['community.contributing', 'CONTRIBUTING.md', 'Document contribution steps and the project checks.', true],
    ['community.changelog', 'CHANGELOG.md', 'Document notable changes between releases.', true],
    ['community.security', 'SECURITY.md', 'Document how to report security vulnerabilities privately.'],
    ['community.code-of-conduct', 'CODE_OF_CONDUCT.md', 'Document community behavior expectations and reporting channels.']
  ]) {
    const locations = [name, '.github/' + name];
    if (docsPlacement) locations.push('docs/' + name);
    const present = docsPlacement
      ? paths.some(path => locations.some(location => location.toLowerCase() === path.toLowerCase()))
      : locations.some(location => paths.includes(location));
    if (config.ignored(name) || present) continue;
    add(id, 'low', 'Review missing community documentation',
      [name + (docsPlacement ? ' (root, docs/ or .github/)' : ' (root or .github/)')], action);
  }

  // GitHub reads a pull request template from the root, docs/ or .github/, as one file or a folder of
  // them, and issue templates from .github/ISSUE_TEMPLATE/ or a legacy single file. Letter case is free.
  // config.yml in that folder only configures the chooser.
  const prTemplatePath = /^(?:docs\/|\.github\/)?pull_request_template(?:\.md|\/[^/]+\.md)$/i;
  const issueTemplateMdPath = /^\.github\/issue_template\/[^/]+\.md$/i;
  const issueTemplateYamlPath = /^\.github\/issue_template\/(?!config\.ya?ml$)[^/]+\.ya?ml$/i;
  const issueTemplateConfigPath = /^\.github\/issue_template\/config\.ya?ml$/i;
  const legacyIssueTemplatePath = /^(?:docs\/|\.github\/)?issue_template\.md$/i;

  if (!paths.some(path => prTemplatePath.test(path)))
    add('community.pr-template', 'low', 'Add a pull request template',
      ['PULL_REQUEST_TEMPLATE.md (root, docs/ or .github/)'],
      'Add a short checklist of the context and checks a reviewer needs.');
  if (!paths.some(path => issueTemplateMdPath.test(path) || issueTemplateYamlPath.test(path) || legacyIssueTemplatePath.test(path)))
    add('community.issue-template', 'low', 'Add issue templates', ['.github/ISSUE_TEMPLATE/ folder'],
      'Add bug report and feature request templates that ask for the version, the steps and the expected result.');

  // Validate contents of supplied GitHub PR and issue templates (respects --only-changed via entries).
  const yamlHasValue = (lines, key, { allowList = false } = {}) => {
    const pattern = new RegExp(`^(["']?)${key}\\1\\s*:(.*)$`);
    const firstKey = lines.find(line => !/^\s*(?:$|#|---(?:\s|$)|%)/.test(line));
    if (!firstKey) return false;
    const indent = firstKey.match(/^ */)[0];
    for (let i = 0; i < lines.length; i++) {
      if (!lines[i].startsWith(indent)) continue;
      const raw = lines[i].slice(indent.length);
      if (!raw.trim() || /^\s*#/.test(raw) || /^\s/.test(raw)) continue;
      const match = pattern.exec(raw);
      if (!match) continue;
      const after = match[2].replace(/\s+#.*$/, '').trim();
      if (after && !/^[|>][-+\d]*$/.test(after)) {
        if (allowList && /^\[\s*\]$/.test(after)) return false;
        const unquoted = after.replace(/^(["'])(.*)\1$/, '$2').trim();
        return Boolean(unquoted);
      }
      for (let j = i + 1; j < lines.length; j++) {
        const next = lines[j].slice(indent.length);
        if (!next.trim() || /^\s*#/.test(next)) continue;
        if (/^\s/.test(next) || (allowList && /^-\s+\S/.test(next))) return true;
        return false;
      }
      return false;
    }
    return false;
  };
  for (const [path, content] of [...entries].sort(([a], [b]) => a.localeCompare(b))) {
    const isPr = prTemplatePath.test(path);
    const isIssueMd = issueTemplateMdPath.test(path);
    const isIssueYaml = issueTemplateYamlPath.test(path);
    const isConfig = issueTemplateConfigPath.test(path);
    const isLegacy = legacyIssueTemplatePath.test(path);
    if (!isPr && !isIssueMd && !isIssueYaml && !isConfig && !isLegacy) continue;
    const text = content.replace(/^\uFEFF/, '');
    if (!text.trim()) {
      add(`community.broken-template:${path}`, 'low', 'Fix broken GitHub issue or pull request template',
        [`${path}: template file is empty`],
        'Fill in the template or fix its YAML frontmatter/fields so GitHub renders it in the issue or pull request chooser.',
        [{ path }]);
      continue;
    }
    const lines = text.split(/\r\n|\n|\r/);
    let problem = null;
    if (isIssueMd) {
      if (lines[0].trim() !== '---') {
        problem = `${path}:1: missing YAML frontmatter (name and about)`;
      } else {
        const close = lines.findIndex((line, index) => index > 0 && /^(?:---|\.\.\.)$/.test(line.trim()));
        if (close < 0) {
          problem = `${path}:1: unclosed YAML frontmatter`;
        } else {
          const fm = lines.slice(1, close);
          const missing = ['name', 'about'].filter(key => !yamlHasValue(fm, key));
          if (missing.length) problem = `${path}:1: frontmatter missing ${missing.join(' and ')}`;
        }
      }
    } else if (isIssueYaml) {
      const missing = [
        ...(!yamlHasValue(lines, 'name') ? ['name'] : []),
        ...(!yamlHasValue(lines, 'description') ? ['description'] : []),
        ...(!yamlHasValue(lines, 'body', { allowList: true }) ? ['body'] : [])
      ];
      if (missing.length) problem = `${path}:1: issue form missing ${missing.join(', ')}`;
    } else if (isConfig) {
      const hasBlank = yamlHasValue(lines, 'blank_issues_enabled');
      const hasLinks = yamlHasValue(lines, 'contact_links', { allowList: true });
      if (!hasBlank && !hasLinks) problem = `${path}:1: config missing blank_issues_enabled or contact_links`;
    }
    if (problem) {
      add(`community.broken-template:${path}`, 'low', 'Fix broken GitHub issue or pull request template',
        [problem],
        'Fill in the template or fix its YAML frontmatter/fields so GitHub renders it in the issue or pull request chooser.',
        [{ path, line: 1 }]);
    }
  }

  const unmatched = sources
    .filter(([path]) => !testsFor(path).length)
    .map(([path]) => path);

  if (unmatched.length) {
    add(
      'tests.mapping',
      'medium',
      'Review modules without matching test names',
      unmatched,
      'Check existing integration coverage first; add behavior tests for uncovered boundaries and failure paths. Filename and directory matching is a heuristic, not coverage.',
      unmatched.map(path => ({ path }))
    );
  }

  const gitignore = entries.find(([path]) => path === '.gitignore');
  if (gitignore) {
    // Check root names only. Later patterns can undo an earlier match.
    const names = ['.DS_Store', 'Thumbs.db', 'node_modules/', '.env'];
    const ignored = new Set();
    let nodeModulesContentsIgnored = false;
    for (const line of gitignore[1].split(/\r?\n/)) {
      if (!line || line.startsWith('#')) continue;
      const pattern = line.trimEnd().replace(/^!?(?:\*\*\/|\/)?/, '');
      if (pattern.endsWith('/**')) {
        // A descendant exception cannot re-include an excluded parent directory.
        if (matchesPart(pattern.slice(0, -3), 'node_modules'))
          nodeModulesContentsIgnored = !line.startsWith('!');
        continue;
      }
      for (const name of names) {
        if (pattern.endsWith('/') && !name.endsWith('/')) continue;
        if (!matchesPart(pattern.replace(/\/$/, ''), name.replace(/\/$/, ''))) continue;
        if (line.startsWith('!')) ignored.delete(name);
        else ignored.add(name);
      }
    }
    if (nodeModulesContentsIgnored) ignored.add('node_modules/');
    const missing = names.filter(name => !ignored.has(name));
    if (missing.length) {
      add('files.gitignore', 'low', 'Review common .gitignore entries', missing,
        'Add the listed patterns to the root .gitignore if they apply to this project.',
        [{ path: '.gitignore' }]);
    }
  }

  const large = [...sizes]
    .map(([path, size]) => [normalizePath(path), size])
    .filter(([path, size]) => size > config.maxFileBytes && !config.ignored(path))
    .sort((a, b) => b[1] - a[1]);
  if (large.length) {
    add(
      'files.large',
      'low',
      'Review unusually large files',
      large.map(([path, size]) => `${path}: ${(size / 1000000).toFixed(1)} MB`),
      'Check that each file belongs in the repository. Add generated files to .gitignore, or track large assets with Git LFS.',
      large.map(([path]) => ({ path }))
    );
  }

  // A zero-byte file under docs/ or scripts/ is usually a leftover placeholder. Dotfiles
  // such as .gitkeep, __init__.py and py.typed are empty on purpose. Elsewhere, presence
  // checks such as the community files do not review contents.
  const empty = entries
    .filter(([path, content]) => content === '' && /(?:^|\/)(?:docs?|scripts)\//.test(path) &&
      !/(?:^|\/)(?:\.[^/]*|__init__\.py|py\.typed)$/.test(path))
    .map(([path]) => path)
    .sort();
  if (empty.length) {
    add(
      'files.empty',
      'low',
      'Review empty files',
      empty,
      'Add the intended content or remove each file. Marker files such as .gitkeep and __init__.py are not listed.',
      empty.map(path => ({ path }))
    );
  }

  // Scratch folders such as tmp/ or logs/ are rarely meant to be tracked. A folder that holds
  // only a marker file such as .gitkeep is intentional, so it is not listed. A path counts once,
  // under its outermost matching directory, and the largest folder is reported first.
  const scratch = new Map();
  for (const path of inventory) {
    if (directories.has(path) || knownDirs.has(path) || (scoped && !changedSet.has(path))) continue;
    const parts = path.split('/');
    for (let depth = 1; depth < parts.length; depth++) {
      if (!scratchName.test(parts[depth - 1])) continue;
      const directory = parts.slice(0, depth).join('/');
      const names = scratch.get(directory);
      if (names) names.push(parts.at(-1));
      else scratch.set(directory, [parts.at(-1)]);
      break;
    }
  }
  const scratchDirs = [...scratch]
    .filter(([, names]) => names.some(name => !markerFile.test(name)))
    .map(([directory, names]) => [directory, names.length])
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  if (scratchDirs.length) {
    add(
      'files.scratch-dir',
      'low',
      'Review temporary or scratch directories',
      scratchDirs.map(([directory, count]) => `${directory}/: ${count} file${count === 1 ? '' : 's'}`),
      'Remove the folder if it is not needed, or add it to .gitignore. A folder that must stay can hold a marker file such as .gitkeep and a short note on its purpose in the README.'
    );
  }

  // Either file is enough to keep line endings consistent.
  const mixed = known.has('.gitattributes') || known.has('.editorconfig')
    ? []
    : entries
      .map(([path, content]) => ({ path, ...countLineEndings(content) }))
      .filter(({ crlf, lf }) => crlf && lf);
  if (mixed.length) {
    add(
      'files.line-endings',
      'low',
      'Set a line ending rule for files with mixed endings',
      mixed.map(({ path, crlf, lf }) => `${path}: ${crlf} CRLF, ${lf} LF`),
      'Add a root .gitattributes with "* text=auto" or an .editorconfig with end_of_line, then normalize these files.',
      mixed.map(({ path }) => ({ path }))
    );
  }

  // A root .gitattributes that never asks Git to normalize text keeps whatever endings each
  // platform wrote. Only a full audit can judge the repository-wide files, not a diff.
  const gitattributes = entries.find(([path]) => path === '.gitattributes');
  if (!scoped && gitattributes) {
    const normalizes = gitattributes[1].split(/\r?\n/).some(line => {
      const rule = line.trim();
      if (!rule || rule.startsWith('#')) return false;
      return /\s(?:text=auto|eol=(?:lf|crlf))(?=\s|$)/.test(rule);
    });
    if (!normalizes) {
      add(
        'files.text-auto',
        'low',
        'Let Git normalize text files through .gitattributes',
        ['.gitattributes: no "text=auto" or "eol=" rule'],
        'Add a line such as "* text=auto" to the root .gitattributes so Git stores text files with LF endings whatever the editor writes.',
        [{ path: '.gitattributes' }]
      );
    }
  }

  // Flag mixed tab/space indentation inside source files or across pure-tab vs pure-space files of the same extension when no root .editorconfig exists.
  const mixedIndent = [];
  if (!known.has('.editorconfig')) {
    const indented = codeEntries
      .filter(([path]) => !generatedPath.test(path))
      .map(([path, content]) => ({ path, ext: path.slice(path.lastIndexOf('.')).toLowerCase(), ...countIndentation(content) }))
      .filter(({ tabs, spaces }) => tabs || spaces);
    const pureStylesByExt = new Map();
    for (const item of indented) {
      if (item.tabs && item.spaces) continue;
      let styles = pureStylesByExt.get(item.ext);
      if (!styles) pureStylesByExt.set(item.ext, styles = { tabs: false, spaces: false });
      if (item.tabs) styles.tabs = true;
      else styles.spaces = true;
    }
    mixedIndent.push(...indented.filter(item => {
      if (item.tabs && item.spaces) return true;
      const styles = pureStylesByExt.get(item.ext);
      return Boolean(styles && styles.tabs && styles.spaces);
    }));
    if (mixedIndent.length) {
      add(
        'files.indentation',
        'low',
        'Set an indentation rule for source files with mixed tabs and spaces',
        mixedIndent.map(({ path, tabs, spaces }) =>
          tabs && spaces ? `${path}: ${tabs} tab, ${spaces} space` : tabs ? `${path}: ${tabs} tab` : `${path}: ${spaces} space`),
        'Add a root .editorconfig with indent_style and indent_size, then normalize indentation in these files.',
        mixedIndent.map(({ path, first }) => (first ? { path, line: first } : { path }))
      );
    }
  }

  // Neither file exists, and the repository already mixes line endings or indentation, so each
  // editor and platform decides on its own. Consistent repositories stay quiet, and a
  // --changed run reports the diff instead of this repository-wide gap.
  if (!scoped && !known.has('.gitattributes') && !known.has('.editorconfig') && (mixed.length || mixedIndent.length)) {
    const evidence = [];
    if (mixed.length) evidence.push(`${mixed.length} text file${mixed.length === 1 ? '' : 's'} with mixed CRLF and LF endings`);
    if (mixedIndent.length) evidence.push(`${mixedIndent.length} source file${mixedIndent.length === 1 ? '' : 's'} with mixed tabs and spaces`);
    add(
      'files.formatting-config',
      'low',
      'Declare the formatting rules contributors should share',
      evidence,
      'Add a root .editorconfig with end_of_line, indent_style and indent_size, or a root .gitattributes with "* text=auto", so editors and Git agree across platforms.'
    );
  }

  const trailingWhitespace = [];
  const missingFinalNewline = [];
  for (const [path, content] of entries) {
    if (!content) continue;
    if (!content.endsWith('\n')) missingFinalNewline.push(path);
    const { count, first } = countTrailingWhitespace(content, /\.(?:md|markdown)$/i.test(path));
    if (count) trailingWhitespace.push({ path, count, first });
  }
  if (trailingWhitespace.length) {
    add(
      'files.trailing-whitespace',
      'low',
      'Trim trailing whitespace from text files',
      trailingWhitespace.map(({ path, count, first }) =>
        `${path}: ${count} ${count === 1 ? 'line' : 'lines'} with trailing whitespace, first at line ${first}`),
      'Remove spaces and tabs at the end of these lines. Many editors can trim trailing whitespace on save.',
      trailingWhitespace.map(({ path, first }) => ({ path, line: first }))
    );
  }
  if (missingFinalNewline.length) {
    add(
      'files.final-newline',
      'low',
      'Add a missing final newline to text files',
      missingFinalNewline.map(path => `${path}: missing final newline`),
      'End each file with a newline character so tools and diffs handle it consistently.',
      missingFinalNewline.map(path => ({ path }))
    );
  }

  // Only paths, contents and (in the CLI) file modes are known, so a script counts as
  // executable when package.json "bin" declares it, it sits in a bin/ folder, it has a
  // shell script extension, or the file mode is executable. A leading shebang also marks a
  // file as a script. A carriage return in the shebang line breaks execution on Unix.
  const declaredBin = new Set();
  for (const [path, { manifest }] of manifests) {
    const bin = manifest?.bin;
    const targets = typeof bin === 'string' ? [bin] : bin && typeof bin === 'object' && !Array.isArray(bin) ? Object.values(bin) : [];
    for (const target of targets) {
      const resolved = typeof target === 'string' && target.trim() && !/^(?:[a-z][a-z\d+.-]*:|[\\/])/i.test(target.trim())
        ? resolveScriptPath(path, target.trim()) : null;
      if (!resolved) continue;
      declaredBin.add(resolved);
      if (!/\.[^/]+$/.test(resolved)) for (const ext of ['.js', '.mjs', '.cjs', '.sh']) declaredBin.add(resolved + ext);
    }
  }
  const executablePaths = new Set([...executables].map(normalizePath));
  const scriptFiles = [];
  for (const [path, content] of entries) {
    if (!content || generatedPath.test(path) || /(?:^|\/)node_modules\//.test(path)) continue;
    const shebang = content.startsWith('#!');
    const name = path.slice(path.lastIndexOf('/') + 1);
    const executable = declaredBin.has(path) ||
      (/(?:^|\/)bin\/[^/]+$/.test(path) && (scriptExtension.test(path) || !/\.[^/]+$/.test(name))) ||
      shellScriptPattern.test(path) || (executablePaths.has(path) && scriptExtension.test(path));
    if (!executable && !shebang) continue;
    scriptFiles.push({ path, content, shebang, executable });
  }
  const missingShebang = scriptFiles.filter(({ executable, shebang }) => executable && !shebang);
  if (missingShebang.length) {
    add(
      'files.shebang',
      'low',
      'Add a shebang line to executable scripts',
      missingShebang.map(({ path }) => {
        const interpreter = interpreterLine(path);
        return interpreter ? `${path}: no shebang line; start the file with ${interpreter}` : `${path}: no shebang line`;
      }),
      'Start each executable script with an interpreter line such as #!/usr/bin/env node or #!/bin/sh, so the shell knows which runtime to use.',
      missingShebang.map(({ path }) => ({ path, line: 1 }))
    );
  }
  const crlfScripts = scriptFiles
    .map(({ path, content }) => ({ path, ...countLineEndings(content) }))
    .filter(({ crlf }) => crlf);
  if (crlfScripts.length) {
    add(
      'files.script-crlf',
      'low',
      'Save executable scripts with LF line endings',
      crlfScripts.map(({ path, crlf }) => `${path}: ${crlf} CRLF ${crlf === 1 ? 'line' : 'lines'}`),
      'Normalize these scripts to LF. A carriage return at the end of the shebang line makes /usr/bin/env and /bin/sh look for an interpreter whose name ends in \\r.',
      crlfScripts.map(({ path }) => ({ path }))
    );
  }

  for (const { path, duplicates } of duplicateJsonKeys(entries)) {
    add(
      `files.json-duplicate-key:${path}`,
      'medium',
      'Remove duplicate keys from a JSON file',
      duplicates.map(({ key, line, first }) => `${path}:${line}: ${JSON.stringify(key)} (first at line ${first})`),
      'Keep one entry for each key. Most parsers silently use the last value and drop the others.',
      duplicates.map(({ line }) => ({ path, line }))
    );
  }

  const lockfilesByDirectory = new Map();
  for (const path of inventory) {
    if (directories.has(path) || knownDirs.has(path)) continue;
    const split = path.lastIndexOf('/') + 1;
    const name = path.slice(split);
    if (!packageLockfiles.has(name)) continue;
    const dir = path.slice(0, split);
    if (!lockfilesByDirectory.has(dir)) lockfilesByDirectory.set(dir, []);
    lockfilesByDirectory.get(dir).push(path);
  }
  for (const [dir, lockfiles] of [...lockfilesByDirectory.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    if (lockfiles.length < 2) continue;
    if (scoped && !lockfiles.some(path => changedSet.has(path))) continue;
    lockfiles.sort();
    add(
      dir ? `files.lockfile-conflict:${dir.slice(0, -1)}` : 'files.lockfile-conflict',
      'medium',
      'Remove competing package-manager lockfiles',
      lockfiles,
      'Keep one package manager and remove the other lockfiles in this directory. Competing lockfiles cause install drift across contributors and CI.',
      lockfiles.map(path => ({ path }))
    );
  }

  for (const [path, content] of sources) {
    const lines = content.split(/\r\n|\n|\r/);

    if (lines.length > 400) {
      add(
        `size:${path}`,
        'medium',
        'Review a large module before changing it',
        [`${path}: ${lines.length} lines`],
        'Identify public behavior and add characterization tests before extracting responsibilities.',
        [{ path }]
      );
    }

    const markers = [];
    const markerLocations = [];

    for (let index = 0; index < lines.length; index++) {
      if (/\b(?:TODO|FIXME|HACK)\b/.test(lines[index]) && !issueReference.test(lines[index])) {
        markers.push(`${path}:${index + 1}`);
        if (includeLocations) markerLocations.push({ path, line: index + 1 });
      }
    }

    if (markers.length) {
      add(
        `debt:${path}`,
        'low',
        'Triage maintenance markers',
        markers,
        'Validate each marker and convert actionable work into a scoped issue.',
        markerLocations
      );
    }

    const silent = emptyCatchLines(path, content);
    if (silent.length) {
      add(
        `empty-catch:${path}`,
        'low',
        'Review empty catch blocks',
        silent.map(line => `${path}:${line}`),
        'Handle, log or rethrow the error, or say in a comment why it is safe to ignore.',
        includeLocations ? silent.map(line => ({ path, line })) : []
      );
    }
  }

  const changedSources = sources.filter(([path]) => changedSet.has(path));
  const relatedTests = new Set();

  for (const [path] of changedSources) {
    for (const test of testsFor(path)) {
      relatedTests.add(test);
    }
  }

  // Explicitly changed tests should also be included in the review plan.
  for (const test of tests) {
    if (changedSet.has(test)) relatedTests.add(test);
  }

  return {
    schemaVersion: 1,

    summary: {
      files: entries.length,
      sourceFiles: sources.length,
      testFiles: codeEntries.length - sources.length,
      findings: findings.length
    },

    findings,

    changePlan: {
      changed: [...changedSet],
      relatedTests: [...relatedTests],
      checklist: changedSet.size
        ? [
            ...linkReviews,
            'Explain the user-visible behavior change.',
            'Verify failure paths and backward compatibility.',
            'Run relevant tests, then the project check suite.',
            'Update documentation and record rollback steps.'
          ]
        : []
    },

    limitations: [
      'Static heuristics only; no code execution, semantic call graph or measured test coverage.',
      'Only supplied text files are analyzed. Review recommendations before applying changes.',
      'Test matching uses filenames and conventional directory layouts. Shared integration tests, custom layouts and multiple source files with the same module key may require manual review.',
      'Markdown links: bounded inline/reference syntax only; anchors are compared with GitHub-style heading slugs; no external URL, HTML link or instruction validation. Missing targets may be excluded from the supplied inventory.'
    ]
  };
}

export function toMarkdown(report) {
  const { summary, findings, changePlan, limitations } = report;
  const singleLine = value => String(value).replace(/[\r\n]/g, ' ');

  return [
    '# RepoRelief maintenance plan',
    '',
    `${summary.files} files · ${summary.sourceFiles} source files · ${summary.testFiles} test files · ${summary.findings} findings`,
    '',
    ...findings.flatMap(finding => [
      `## [${finding.priority}] ${finding.title}`,
      '',
      ...finding.evidence.map(item => `- ${singleLine(item)}`),
      '',
      singleLine(finding.action),
      ''
    ]),
    '## Change review',
    '',
    ...changePlan.checklist.map(item => `- [ ] ${singleLine(item)}`),
    '',
    'Related tests (filename and directory heuristic):',
    '',
    ...(changePlan.relatedTests.length
      ? changePlan.relatedTests.map(path => `- ${singleLine(path)}`)
      : ['- No related tests identified.']),
    '',
    '## Limits',
    '',
    ...limitations.map(item => `- ${singleLine(item)}`),
    ''
  ].join('\n');
}
