/** A line that ends front matter. */
const CLOSE = /^(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/m;
/** Front matter's first line: a key (`title:`, `"a b":`) or a comment, not a list's `- `. */
const FIRST = /^(?:#|(?!-\s)\S.*?:(?:\s|$))/;
/** Any later unindented line of a mapping: a key, a comment, or an item of a key's list (`- a`, as YAML lets it go unindented). */
const LINE = /^(?:#|-(?:\s|$)|\S.*?:(?:\s|$))/;
/** A key's line, at the top level: `title:`, `"a b":`. */
const KEY = /^(?!#|-(?:\s|$))\S.*?:(?:\s|$)/m;
/** A top-level `key: value` line. */
const KEY_VALUE = /^([\w-]+)[ \t]*:[ \t]*(.*?)\s*$/;

/**
 * The front matter `text` opens with, as YAML front matter is found: `---` on the first line, to the
 * next line of `---` or `...`. Its first line is a key or a comment (or there is none), at least
 * one line is a key, and every other unindented line a key, a comment or a key's list item, as in a
 * YAML mapping, so a rule followed by a blank line, a list, prose or a heading isn't taken for it. Returns the YAML between, and where the
 * Markdown after it starts.
 */
export function frontMatterOf(text: string): { yaml: string; end: number } | null {
  const open = /^---[ \t]*\r?\n/.exec(text);
  if (!open) return null;
  const rest = text.slice(open[0].length);
  const close = CLOSE.exec(rest);
  if (!close) return null;
  const yaml = rest.slice(0, close.index);
  // Comments alone aren't front matter: `---`, `# Title`, `---` is a rule, a heading and a rule.
  if (yaml && (!FIRST.test(yaml) || !KEY.test(yaml))) return null;
  // A block mapping: what isn't indented is a key, so prose between two rules isn't taken for it.
  if (yaml.split(/\r?\n/).some((line) => /^\S/.test(line) && !LINE.test(line))) return null;
  return { yaml, end: open[0].length + close.index + close[0].length };
}

/**
 * Front matter's top-level `key: value` lines; a value that is JSON is read as JSON, anything else
 * as text. A key with nothing after it, a list or a mapping under it, is left out: this isn't a
 * YAML reader, and the rules read scalars.
 */
export function readFrontMatter(yaml: string): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  for (const line of yaml.split(/\r?\n/)) {
    const [, key, value] = KEY_VALUE.exec(line) ?? [];
    if (key === undefined || !value) continue;
    try {
      data[key] = JSON.parse(value);
    } catch {
      data[key] = value.replace(/^'(.*)'$/, "$1");
    }
  }
  return data;
}
