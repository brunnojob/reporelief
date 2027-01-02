// Find environment variables that code reads but .env.example does not list.

const keyPattern = String.raw`([A-Za-z_]\w*)`;
const scriptReads = [
  new RegExp(String.raw`\b(?:process|import\.meta)\.env(?:\?)?\.${keyPattern}`, 'g'),
  new RegExp(String.raw`\b(?:process|import\.meta)\.env(?:\?\.)?\[\s*(["'\`])${keyPattern}\1\s*\]`, 'g')
];
const destructured = /\{([^{}]*)\}\s*=\s*(?:process|import\.meta)\.env\b(?!\s*[.[?])/g;
const pythonReads = [
  new RegExp(String.raw`\bgetenv\(\s*(["'])${keyPattern}\1`, 'g'),
  new RegExp(String.raw`\benviron(?:\.get\(|\[)\s*(["'])${keyPattern}\1`, 'g')
];

// Set by the system, a shell, a CI service, or the runtime and its tools.
const provided = new Set(['CI', 'HOME', 'PATH', 'PWD', 'SHELL', 'TERM', 'TMPDIR', 'TMP', 'TEMP', 'USER', 'USERNAME', 'USERPROFILE',
  'LANG', 'TZ', 'EDITOR', 'APPDATA', 'LOCALAPPDATA', 'PROGRAMFILES', 'PROGRAMDATA', 'SYSTEMROOT', 'WINDIR', 'COMSPEC', 'HOSTNAME',
  'DISPLAY', 'WAYLAND_DISPLAY', 'COLORTERM', 'NO_COLOR', 'FORCE_COLOR', 'VIRTUAL_ENV', 'NODE_ENV', 'NODE_OPTIONS', 'NODE_PATH', 'NODE_DEBUG',
  'DEV', 'PROD', 'SSR', 'MODE', 'BASE_URL', 'VITEST', 'JEST_WORKER_ID', 'NEXT_RUNTIME', 'NEXT_PHASE', 'VERCEL', 'NETLIFY']);
const providedPrefix = /^(?:npm_|GITHUB_|RUNNER_|XDG_|LC_|PYTHON|VERCEL_)/;

// Blank comments and the text of string literals, but keep offsets, so a name
// that is only spelled out in help text is not read as code. The expressions
// inside a template literal or an f-string stay, because they do run. A string
// holding nothing but a name also stays: it is the key in process.env['NAME']
// or os.getenv('NAME'), and on its own it cannot look like a read.
function maskNonCode(text, python) {
  const out = text.split('');
  const blank = (from, to) => {
    for (let i = from; i < to; i++) if (out[i] !== '\n' && out[i] !== '\r') out[i] = ' ';
  };
  const nameOnly = (from, to) => /^[A-Za-z_]\w*$/.test(text.slice(from, to));

  // A quoted string starting at start. Returns the index just past it.
  function quoted(start, end) {
    const quote = text[start];
    const triple = python && text.startsWith(quote.repeat(3), start);
    const width = triple ? 3 : 1;
    let i = start + width;
    while (i < end) {
      if (text[i] === '\\') { i += 2; continue; }
      if (triple ? text.startsWith(quote.repeat(3), i) : text[i] === quote) break;
      if (!triple && text[i] === '\n') break;
      i++;
    }
    const close = Math.min(i, end);
    if (!nameOnly(start + width, close)) blank(start + width, close);
    return close + (close < end && text[close] === quote ? width : 0);
  }

  // The text parts of a template literal or f-string, keeping its expressions.
  function interpolated(start, end, opener, closer) {
    let textFrom = start;
    let i = start;
    while (i < end) {
      if (text[i] === '\\') { i += 2; continue; }
      if (text.startsWith(closer, i)) {
        blank(textFrom, i);
        return i + closer.length;
      }
      if (text.startsWith(opener, i)) {
        // In an f-string, a doubled brace is a literal brace, not an expression.
        if (python && text[i + opener.length] === opener) { i += opener.length * 2; continue; }
        blank(textFrom, i);
        const exprEnd = code(i + opener.length, end, true);
        i = Math.min(exprEnd + 1, end);
        textFrom = i;
        continue;
      }
      if (python && text[i] === '\n' && closer.length === 1) break;
      i++;
    }
    blank(textFrom, Math.min(i, end));
    return i;
  }

  // Code from start to end. With stopAtBrace, returns at the } that closes the
  // interpolation the code sits in, instead of scanning past it.
  function code(start, end, stopAtBrace = false) {
    let depth = 0;
    let i = start;
    while (i < end) {
      const char = text[i];
      const next = text[i + 1];
      if (python && char === '#') {
        let j = i;
        while (j < end && text[j] !== '\n') j++;
        blank(i, j);
        i = j;
      } else if (!python && char === '/' && (next === '/' || next === '*')) {
        let j = i + 2;
        if (next === '/') while (j < end && text[j] !== '\n') j++;
        else while (j < end && !(text[j] === '*' && text[j + 1] === '/')) j++;
        j = Math.min(next === '*' ? j + 2 : j, end);
        blank(i, j);
        i = j;
      } else if (char === '"' || char === "'") {
        // An f-string keeps its expressions; any other string is text.
        const fString = python && /(?:^|[^\w.])(?:[rR][fF]|[fF][rR]|[fF])$/.test(text.slice(Math.max(0, i - 4), i));
        if (!fString) i = quoted(i, end);
        else if (text.startsWith(char.repeat(3), i)) i = interpolated(i + 3, end, '{', char.repeat(3));
        else i = interpolated(i + 1, end, '{', char);
      } else if (!python && char === '`') {
        i = interpolated(i + 1, end, '${', '`');
      } else if (stopAtBrace && char === '{') {
        depth++;
        i++;
      } else if (stopAtBrace && char === '}') {
        if (depth === 0) return i;
        depth--;
        i++;
      } else i++;
    }
    return end;
  }

  code(0, text.length);
  return out.join('');
}

function envReads(path, content) {
  const python = /\.py$/i.test(path);
  if (!python && !/\.[cm]?[jt]sx?$/i.test(path)) return [];
  if (!(python ? /getenv|environ/ : /\benv\b/).test(content)) return [];
  const code = maskNonCode(content, python);
  const reads = [];
  for (const pattern of python ? pythonReads : scriptReads) {
    for (const match of code.matchAll(pattern)) {
      // An assignment sets the variable.
      if (/^(?:\])?\s*(?:[|&?]{2})?=(?![=>])/.test(code.slice(match.index + match[0].length))) continue;
      reads.push({ key: match.at(-1), index: match.index });
    }
  }
  if (!python) {
    for (const match of code.matchAll(destructured)) {
      for (const part of match[1].split(',')) {
        const key = /^\s*([A-Za-z_]\w*)\s*(?:[:=]|$)/.exec(part)?.[1];
        if (key) reads.push({ key, index: match.index });
      }
    }
  }
  reads.sort((a, b) => a.index - b.index);
  let offset = 0;
  let line = 1;
  return reads.map(({ key, index }) => {
    while (offset < index) {
      if (code[offset++] === '\n') line++;
    }
    return { key, line };
  });
}

/**
 * Compare the variables read in sources with the nearest .env.example in the
 * same or a parent directory. Returns names and source lines, never values.
 */
export function undocumentedEnvKeys(entries, sources) {
  const examples = new Map();
  for (const [path, content] of entries) {
    if (!/(?:^|\/)\.env\.example$/.test(path)) continue;
    const keys = new Set();
    // A commented-out key documents an optional variable.
    for (const match of content.matchAll(/^[ \t]*(?:#+[ \t]*)?(?:export[ \t]+)?([A-Za-z_]\w*)[ \t]*=/gm)) keys.add(match[1]);
    examples.set(path.slice(0, -'.env.example'.length), { path, keys, missing: new Map() });
  }
  if (!examples.size) return [];

  for (const [path, content] of sources) {
    let directory = path;
    let example;
    do {
      directory = directory.replace(/[^/]*\/?$/, '');
      example = examples.get(directory);
    } while (!example && directory);
    if (!example) continue;
    for (const { key, line } of envReads(path, content)) {
      if (example.keys.has(key) || provided.has(key.toUpperCase()) || providedPrefix.test(key) || example.missing.has(key)) continue;
      example.missing.set(key, { key, path, line });
    }
  }
  return [...examples.values()].filter(({ missing }) => missing.size)
    .map(({ path, missing }) => ({ path, missing: [...missing.values()] }));
}
