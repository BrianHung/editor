import type { Node } from "prosemirror-model";

/** How a query is matched. */
export interface FindOptions {
  /** Letters must match in case. Off by default. */
  caseSensitive: boolean;
  /** A match can't start or end inside a word. Off by default. */
  wholeWord: boolean;
  /** The query is a JavaScript regular expression. Off by default. */
  regex: boolean;
}

/** A match, as document positions. */
export interface FindMatch {
  from: number;
  to: number;
}

/** Every option off: case-insensitive, any part of a word, plain text. */
export const defaultFindOptions: FindOptions = { caseSensitive: false, wholeWord: false, regex: false };

/** Stands in for an inline node that isn't text, so offsets in a block's text are positions. */
const OBJECT = "￼";
const SPECIAL = /[\\^$.*+?()[\]{}|/]/g;
const WORD = "[\\p{L}\\p{N}\\p{M}_]";
const SYNTAX = /[\\^$.*+?()[\]{}|/]/;

/**
 * `source` with escapes of punctuation that isn't regex syntax (`\-`, `\:`, `\"`) unescaped
 * outside character classes, which the `u` flag otherwise rejects. Inside a class they stay.
 */
function looseEscapes(source: string): string {
  let out = "";
  let inClass = false;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i]!;
    if (ch === "\\" && i + 1 < source.length) {
      const next = source[i + 1]!;
      out += !inClass && !/[\p{L}\p{N}_]/u.test(next) && !SYNTAX.test(next) ? next : ch + next;
      i++;
      continue;
    }
    if (ch === "[") inClass = true;
    else if (ch === "]") inClass = false;
    out += ch;
  }
  return out;
}

/**
 * The query as a global regular expression, or the reason it isn't one. An empty query is null:
 * it matches nothing.
 */
export function compileQuery(query: string, options: FindOptions): { pattern: RegExp | null; error: string | null } {
  if (!query) return { pattern: null, error: null };
  let source = options.regex ? looseEscapes(query) : query.replace(SPECIAL, "\\$&");
  if (options.wholeWord) source = `(?<!${WORD})(?:${source})(?!${WORD})`;
  try {
    return { pattern: new RegExp(source, options.caseSensitive ? "gu" : "giu"), error: null };
  } catch (e) {
    return { pattern: null, error: e instanceof Error ? e.message : String(e) };
  }
}

/** A textblock's content as a string whose offsets are positions from its start. */
export function blockText(block: Node): string {
  let text = "";
  block.forEach((child) => {
    text += child.isText ? child.text! : OBJECT.repeat(child.nodeSize);
  });
  return text;
}

/** The matches inside one textblock, whose content starts at `start`. Empty matches are skipped. */
export function matchBlock(block: Node, start: number, pattern: RegExp, out: FindMatch[] = []): FindMatch[] {
  const text = blockText(block);
  pattern.lastIndex = 0;
  for (let m = pattern.exec(text); m; m = pattern.exec(text)) {
    if (!m[0]) {
      // Step past an empty match, by a whole code point.
      pattern.lastIndex += (text.codePointAt(pattern.lastIndex) ?? 0) > 0xffff ? 2 : 1;
      continue;
    }
    out.push({ from: start + m.index, to: start + m.index + m[0].length });
  }
  return out;
}

/** Every match in the textblocks overlapping `from`–`to` (the whole document by default), in order. */
export function matchRange(doc: Node, pattern: RegExp, from = 0, to = doc.content.size): FindMatch[] {
  const out: FindMatch[] = [];
  doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isTextblock) return true;
    matchBlock(node, pos + 1, pattern, out);
    return false;
  });
  return out;
}

/**
 * What `replacement` reads as for a match: in a regular expression, `$&`, `$1` and `$<name>` stand
 * for the match and its groups, and `$$` for a dollar sign, as in `String.prototype.replace`.
 */
export function expandReplacement(replacement: string, match: RegExpExecArray | null): string {
  if (!match) return replacement;
  return replacement.replace(/\$(\$|&|\d{1,2}|<([^>]*)>)/g, (all, token: string, name?: string) => {
    if (token === "$") return "$";
    if (token === "&") return match[0];
    if (name !== undefined) return match.groups?.[name] ?? "";
    const index = Number(token);
    return index > 0 && index < match.length ? (match[index] ?? "") : all;
  });
}
