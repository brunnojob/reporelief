const string = /"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[\da-fA-F]{4}))*"/y;
const scalar = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?(?![\w.])|(?:true|false|null)(?!\w)/y;

// Find where JSON stops being valid. JSON.parse words this differently in each engine
// and does not always give a position, so the reports would not match across browsers.
function jsonError(text) {
  let i = 0;
  const closers = [];
  const skip = () => { while (i < text.length && ' \t\r\n'.includes(text[i])) i++; };
  const read = pattern => {
    pattern.lastIndex = i;
    const match = pattern.exec(text)?.[0];
    if (match === undefined) return false;
    i += match.length;
    return true;
  };
  const key = () => {
    skip();
    if (!read(string)) return 'a double-quoted key';
    skip();
    if (text[i] !== ':') return '":"';
    i++;
  };

  for (;;) {
    skip();
    const closer = { '{': '}', '[': ']' }[text[i]];
    if (closer) {
      i++;
      skip();
      if (text[i] !== closer) {
        closers.push(closer);
        const expected = closer === '}' && key();
        if (expected) return { index: i, expected };
        continue;
      }
      i++;
    } else if (!read(string) && !read(scalar)) return { index: i, expected: 'a value' };

    for (skip(); closers.length && text[i] === closers.at(-1); skip()) {
      closers.pop();
      i++;
    }
    if (!closers.length) return i < text.length ? { index: i, expected: 'the end of the block' } : undefined;
    if (text[i] !== ',') return { index: i, expected: `"," or "${closers.at(-1)}"` };
    i++;
    const expected = closers.at(-1) === '}' && key();
    if (expected) return { index: i, expected };
  }
}

const isJson = text => { try { JSON.parse(text); return true; } catch { return false; } };

// Fenced code blocks, also inside lists and quotes. An unclosed one has closed: false.
// line and end are the numbers of the first and last line, including the fences.
export function fencedBlocks(text) {
  const blocks = [];
  let block;
  let list = false;

  for (const [index, line] of text.split(/\r\n|\n|\r/).entries()) {
    const [, container, indent, content] = line.match(/^((?:[ \t]*(?:>|(?:[-*+]|\d{1,9}[.)])(?=[ \t])))*)([ \t]*)(.*)$/s);
    const quoteDepth = container.split('>').length - 1;
    // A fence ends when any enclosing quote ends.
    if (block && quoteDepth < block.quoteDepth) {
      block.closed = true;
      block = undefined;
    }

    const [, marker, info] = content.match(/^(`{3,}|~{3,})(.*)$/s) ?? [];
    const opens = marker && !(marker[0] === '`' && info.includes('`')) &&
      (list || container || !/^(?: {4}|\t)/.test(indent));

    // Indented four or more columns past the start of the block, a fence is part of its text.
    const column = (container + indent).replaceAll('\t', '    ').length;

    if (block) {
      const fits = marker && quoteDepth === block.quoteDepth &&
        marker[0] === block.marker[0] && marker.length >= block.marker.length &&
        column < block.column + 4;
      if (fits && !info.trim()) {
        block.closed = true;
        block.end = index + 1;
        block = undefined;
        continue;
      }
      // A fence with a language cannot close a block, so the closing one was forgotten.
      if (!fits || !opens || !/^[ \t]*[\w+#.-]+[ \t]*$/.test(info)) {
        // Strip only the enclosing quotes. Extra markers belong to the code.
        let start = 0;
        for (let i = 0; i < block.quoteDepth; i++) start = line.indexOf('>', start) + 1;
        block.lines.push(line.slice(start));
        block.end = index + 1;
        continue;
      }
    }

    if (/(?:[-*+]|\d[.)])$/.test(container)) list = true;
    else if (content && !container && !indent) list = false;

    if (opens) {
      block = {
        marker, column, line: index + 1, end: index + 1, closed: false, lines: [], quoteDepth,
        language: info.trim().split(/\s/)[0].toLowerCase()
      };
      blocks.push(block);
    }
  }

  return blocks;
}

// Unclosed fences and syntax errors in blocks tagged as json.
export function fenceProblems(entries) {
  const problems = [];

  for (const [path, text] of entries) {
    if (!/\.(?:md|markdown)$/i.test(path)) continue;

    for (const { marker, line, closed, language, lines } of fencedBlocks(text)) {
      if (!closed) {
        problems.push({ path, line, fence: marker + language });
        continue;
      }
      const json = lines.join('\n');
      // Docs often show only part of an object or list, or one value per line.
      const part = json.replace(/,\s*$/, '');
      if (language !== 'json' || !json.trim() || isJson(json) || isJson(`{${part}}`) || isJson(`[${part}]`) ||
        lines.every(value => !value.trim() || isJson(value))) continue;

      const error = jsonError(json);
      // A comment or an ellipsis is there on purpose.
      if (!error || /^(?:\/[/*]|\.{3}|…)/.test(json.slice(error.index, error.index + 3))) continue;
      const found = /^(?:"[^"\n]*"?|[\w.-]+|\S)/.exec(json.slice(error.index, error.index + 40))?.[0];
      problems.push({
        path, line: line + json.slice(0, error.index).split('\n').length,
        expected: error.expected, found: found ?? 'the end of the block'
      });
    }
  }

  return problems;
}
