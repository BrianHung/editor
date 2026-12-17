import type { Node } from "prosemirror-model";
import type { HighlightedToken, TextEdit } from "./options";
import { editorError } from "@editor-components/core/internal";

/* Text, lines and tokens: the pure helpers the plugin draws with. */

// Shiki's `fontStyle` flags.
const ITALIC = 1;
const BOLD = 2;
const UNDERLINE = 4;
const STRIKETHROUGH = 8;

// Equal runs share one `htmlStyle` object, so each is stringified once.
const styleCache = new WeakMap<Readonly<Record<string, string>>, string>();

/**
 * A CSS-variable color's font style, read from the variable beside it as Pierre names them
 * (`--editor-code-comment-font-style`), so a style can set italic comments; unset, it inherits.
 */
function fontStyleVariable(color: string | undefined): string | false {
  const variable = color && /^var\((--[\w-]+)/.exec(color)?.[1];
  return !!variable && `font-style:var(${variable}-font-style, inherit)`;
}

/** A token's inline style: Pierre's `htmlStyle` when it has one, else its color and `fontStyle` flags. */
export function tokenStyle(token: HighlightedToken): string {
  const { htmlStyle } = token;
  if (htmlStyle) {
    let style = styleCache.get(htmlStyle);
    if (style === undefined) {
      style = [...Object.entries(htmlStyle).map(([name, value]) => `${name}:${value}`), !htmlStyle["font-style"] && fontStyleVariable(htmlStyle.color)]
        .filter(Boolean)
        .join(";");
      styleCache.set(htmlStyle, style);
    }
    return style;
  }
  const flags = token.fontStyle ?? 0;
  const lines = [flags & UNDERLINE && "underline", flags & STRIKETHROUGH && "line-through"].filter(Boolean);
  return [
    token.color && `color:${token.color}`,
    flags & ITALIC ? "font-style:italic" : fontStyleVariable(token.color),
    flags & BOLD && "font-weight:bold",
    lines.length && `text-decoration:${lines.join(" ")}`,
  ]
    .filter(Boolean)
    .join(";");
}

/** Where each line of `text` starts, and one past the end. */
export function lineStarts(text: string): number[] {
  const starts = [0];
  for (let i = text.indexOf("\n"); i !== -1; i = text.indexOf("\n", i + 1)) starts.push(i + 1);
  starts.push(text.length + 1);
  return starts;
}

/** Where line `line` starts, from `lineStarts`. */
export function lineStart(starts: readonly number[], line: number): number {
  const at = starts[line];
  if (at === undefined)
    throw editorError("code-highlights/line-out-of-range", `Line ${line} is past the block's ${starts.length - 1} lines.`, { kind: RangeError });
  return at;
}

/** The one replacement that turns `before` into `after`, in `before`'s lines and columns. */
export function editBetween(before: string, after: string): TextEdit {
  let start = 0;
  const shorter = Math.min(before.length, after.length);
  while (start < shorter && before.charCodeAt(start) === after.charCodeAt(start)) start++;
  let end = 0;
  while (end < shorter - start && before.charCodeAt(before.length - 1 - end) === after.charCodeAt(after.length - 1 - end)) end++;
  // The line `offset` is on, and how far into it. `lastIndexOf` reads a negative start as 0, so the
  // first line is asked apart: at offset 0, a newline there is after it.
  const position = (offset: number) => {
    const lineStart = offset ? before.lastIndexOf("\n", offset - 1) + 1 : 0;
    let line = 0;
    for (let i = before.indexOf("\n"); i !== -1 && i < offset; i = before.indexOf("\n", i + 1)) line++;
    return { line, character: offset - lineStart };
  };
  return { range: { start: position(start), end: position(before.length - end) }, newText: after.slice(start, after.length - end) };
}

const isCode = (node: Node) => !!node.type.spec.code && node.isTextblock;

/** Every code block in `doc`. */
export function codeBlocks(doc: Node, each: (node: Node, pos: number) => void) {
  doc.descendants((node, pos) => {
    if (isCode(node)) each(node, pos);
    return !node.isTextblock;
  });
}

/**
 * Each textblock that `ranges` (`changedRanges`, in `doc`) reach into or touch, once. A range is
 * widened by one on each side, as a wrap, an unwrap or a type change around a block (a caption
 * added) changes only the positions beside it; a range left empty by a deletion still reaches the
 * block it is inside.
 */
export function textblocksTouched(doc: Node, ranges: readonly [number, number][], each: (node: Node, pos: number) => void) {
  const seen = new Set<number>();
  for (const [from, to] of ranges) {
    doc.nodesBetween(Math.max(0, from - 1), Math.min(doc.content.size, to + 1), (node, pos) => {
      if (node.isTextblock && !seen.has(pos)) {
        seen.add(pos);
        each(node, pos);
      }
      return !node.isTextblock;
    });
  }
}

/** The code blocks `ranges` reach, as `textblocksTouched` finds them: the only ones an edit can have changed. */
export function codeBlocksTouched(doc: Node, ranges: readonly [number, number][], each: (node: Node, pos: number) => void) {
  textblocksTouched(doc, ranges, (node, pos) => isCode(node) && each(node, pos));
}

/**
 * The lines a replaced range covers. Mapping drops the decorations in a replaced range, so its
 * lines are drawn again even when the new text is the same as the old.
 */
export function replacedLines(touched: readonly [number, number][], start: number, starts: number[]): [number, number][] {
  const end = start + lineStart(starts, starts.length - 1) - 1;
  const lines: [number, number][] = [];
  for (const [from, to] of touched) {
    if (to < start || from > end) continue;
    let first = 0;
    while (first + 1 < starts.length - 1 && start + lineStart(starts, first + 1) <= from) first++;
    let last = first;
    while (last + 1 < starts.length - 1 && start + lineStart(starts, last + 1) <= to) last++;
    lines.push([first, last + 1]);
  }
  return lines;
}

/** Line ranges sorted and joined, so no line is drawn twice. */
export function merge(ranges: [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  for (const [from, to] of [...ranges].sort((a, b) => a[0] - b[0])) {
    const last = out[out.length - 1];
    if (last && from <= last[1]) last[1] = Math.max(last[1], to);
    else out.push([from, to]);
  }
  return out;
}
