import type { Node } from "prosemirror-model";
import { Decoration, DecorationSet } from "prosemirror-view";
import {
  type CodeHighlighter,
  type CodeHighlightsOptions,
  type HighlightedToken,
  type HighlightsOptions,
  withLanguage,
  type TextEdit,
  type LiveTokenizer,
} from "./options";
import type { Tokens } from "./themes";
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
function tokenStyle(token: HighlightedToken): string {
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
function lineStarts(text: string): number[] {
  const starts = [0];
  for (let i = text.indexOf("\n"); i !== -1; i = text.indexOf("\n", i + 1)) starts.push(i + 1);
  starts.push(text.length + 1);
  return starts;
}

/** Where line `line` starts, from `lineStarts`. */
function lineStart(starts: readonly number[], line: number): number {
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
function textblocksTouched(doc: Node, ranges: readonly [number, number][], each: (node: Node, pos: number) => void) {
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
function replacedLines(touched: readonly [number, number][], start: number, starts: number[]): [number, number][] {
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
function merge(ranges: [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  for (const [from, to] of [...ranges].sort((a, b) => a[0] - b[0])) {
    const last = out[out.length - 1];
    if (last && from <= last[1]) last[1] = Math.max(last[1], to);
    else out.push([from, to]);
  }
  return out;
}

/* Drawing code blocks as decorations: highlighted with the live tokenizer, or painted from a language's tokens. */

/** The options a block is highlighted with, and its colors: from the first tokens this editor had. */
export interface Theme {
  readonly options: HighlightsOptions;
  /** `--editor-code-theme-foreground` and `-background`, on each highlighted block. */
  readonly rootStyle: string;
}

/** One update to the decorations: the set as mapped, and what goes from it and comes into it. */
export interface Redraw {
  readonly decorations: DecorationSet;
  readonly remove: Decoration[];
  readonly add: Decoration[];
}

interface RootSpec {
  highlights: "root";
  /** Null for a block painted whole, before Pierre loaded. */
  block: Block | null;
  /** The language it was drawn in. */
  language: string;
}

/** Whether a decoration's spec is a token's, or a block's root. */
const isToken = (spec: { highlights?: string | undefined }) => spec.highlights === "token";
export const isRoot = (spec: { highlights?: string | undefined }) => spec.highlights === "root";
/** The `Block` a block's node decoration carries; null for one painted before Pierre. */
export const blockOf = (root: Decoration | undefined): Block | null => root?.spec.block ?? null;

/** Whether Pierre highlights `language`. */
const supported = (pierre: CodeHighlighter, language: string) => pierre.isSupportedLanguage(language) || pierre.isRegisteredLanguage(language);
/** What a block without a language is highlighted as, from its code. */
type GuessLanguage = NonNullable<CodeHighlightsOptions["guessLanguage"]>;

/** The language a block is highlighted in: its own, or else a guess for a block that takes one (an equation takes none). */
export const languageOf = (node: Node, guess?: GuessLanguage) =>
  String(node.attrs.language || (guess && "language" in node.attrs ? guess(node.textContent) : "") || "").toLowerCase();

/** The theme of tokens from `from`: Pierre with `options`, or a language's tokens, made with them. */
export function themeOf(from: CodeHighlighter | Tokens, options: HighlightsOptions): Theme {
  const { fg, bg, rootStyle } = typeof from === "function" ? from("", "text") : from.codeToTokens("", withLanguage(options, "text"));
  return { options, rootStyle: rootStyle || (fg && bg ? `--editor-code-theme-foreground:${fg};--editor-code-theme-background:${bg}` : "") };
}

/** The node decoration a highlighted block carries: the theme's colours, and the `Block` and language it was drawn as. */
const rootDecoration = (node: Node, pos: number, block: Block | null, theme: Theme, language: string) =>
  Decoration.node(pos, pos + node.nodeSize, theme.rootStyle ? { style: theme.rootStyle } : {}, { highlights: "root", block, language } satisfies RootSpec);

/** A token's inline decoration at `at`, or null for one with no text or no style. */
function token(at: number, item: HighlightedToken) {
  const style = item.content && tokenStyle(item);
  return style ? Decoration.inline(at, at + item.content.length, { style, "data-code-token": "" }, { highlights: "token" }) : null;
}

/** The node decoration of the block at `pos`, if it is highlighted. */
const rootAt = (decorations: DecorationSet, node: Node, pos: number) =>
  decorations.find(pos, pos + node.nodeSize, isRoot).find((d) => d.from === pos && d.to === pos + node.nodeSize);

/**
 * Every decoration of the block at `pos`: its root and its tokens, with a token that runs on past it
 * (mapped over a split of the block it was made in).
 */
const inBlock = (decorations: DecorationSet, node: Node, pos: number) =>
  decorations.find(pos, pos + node.nodeSize).filter((d) => d.from < pos + node.nodeSize && d.to > pos);

/** What highlights with the live tokenizer: Pierre, the theme, and the editor's tokenizers. */
export interface Highlighter {
  readonly pierre: CodeHighlighter;
  readonly theme: Theme;
  readonly tokenizers: Tokenizers;
  readonly guess?: GuessLanguage | undefined;
}

/**
 * Highlight the block at `pos` again, as far as it changed from the `Block` its decoration
 * carries: a block of the same language sends its tokenizer the edit and redraws the lines it
 * re-tokenized, and those the `touched` ranges cover (mapping dropped their decorations); any other
 * is tokenized whole. With `touched` null, it is tokenized whole whatever it was.
 */
export function highlight(
  { pierre, theme, tokenizers, guess }: Highlighter,
  node: Node,
  pos: number,
  touched: readonly [number, number][] | null,
  redraw: Redraw,
) {
  const { decorations, remove, add } = redraw;
  const language = languageOf(node, guess);
  const text = node.textContent;
  const previousRoot = rootAt(decorations, node, pos);
  const previous = touched ? blockOf(previousRoot) : null;
  if (!language || !supported(pierre, language)) {
    // Plain, its root and tokens gone with it (an equation's `math_block`, which has no language).
    remove.push(...inBlock(decorations, node, pos));
    if (previous) tokenizers.take(previous)?.dispose();
    return;
  }
  const start = pos + 1;
  const starts = lineStarts(text);
  const block = previous && previous.language === language && previous.text === text ? previous : { language, text };
  let live = previous?.language === language ? tokenizers.take(previous) : undefined;
  let lines: [number, number][];
  if (live && previous) {
    const changes = previous.text === text ? [] : live.applyEdits([editBetween(previous.text, text)]).lineChanges;
    lines = merge(changes.map((change): [number, number] => [change.newStartLine, change.newEndLine]).concat(replacedLines(touched ?? [], start, starts)));
    if (block !== previous && previousRoot) {
      remove.push(previousRoot);
      add.push(rootDecoration(node, pos, block, theme, language));
    }
  } else {
    // New, of a new language, or its tokenizer gone with another state: drawn whole.
    if (previous) tokenizers.take(previous)?.dispose();
    live = new pierre.LiveTokenizer({ ...withLanguage(theme.options, language), code: text });
    lines = [[0, starts.length - 1]];
    remove.push(...inBlock(decorations, node, pos));
    add.push(rootDecoration(node, pos, block, theme, language));
  }
  tokenizers.give(block, live);
  for (const [from, to] of lines) {
    const last = Math.min(to, starts.length - 1);
    const lineFrom = start + lineStart(starts, from);
    const lineTo = start + lineStart(starts, last);
    remove.push(...decorations.find(lineFrom, lineTo, isToken).filter((d) => d.from >= lineFrom && d.from < lineTo));
    for (let line = from; line < last; line++) {
      const at = start + lineStart(starts, line);
      for (const item of live.getLineTokens(line).tokens) {
        const decoration = token(at + item.offset, item);
        if (decoration) add.push(decoration);
      }
    }
  }
}

/**
 * Drop the decorations of the textblocks `touched` reaches that aren't code: a block turned into a
 * paragraph keeps its colours through the mapping otherwise.
 */
export function unhighlight(doc: Node, touched: readonly [number, number][], { decorations, remove }: Redraw) {
  textblocksTouched(doc, touched, (node, pos) => {
    if (!node.type.spec.code) remove.push(...inBlock(decorations, node, pos));
  });
}

/** Drop the colours of a code block painted in a language it no longer has, before Pierre can draw it again. */
export function unpaint(node: Node, pos: number, { decorations, remove }: Redraw, guess?: GuessLanguage) {
  const root = rootAt(decorations, node, pos);
  if (root && root.spec.language !== languageOf(node, guess)) remove.push(...inBlock(decorations, node, pos));
}

/** Paint the blocks of `language` whole, from the tokens `loadLanguage` gave, before Pierre is here. */
export function paint(doc: Node, language: string, tokens: Tokens, theme: Theme, { decorations, remove, add }: Redraw, guess?: GuessLanguage) {
  codeBlocks(doc, (node, pos) => {
    if (languageOf(node, guess) !== language) return;
    remove.push(...inBlock(decorations, node, pos));
    add.push(rootDecoration(node, pos, null, theme, language));
    for (const line of tokens(node.textContent, language).tokens) {
      for (const item of line) {
        const decoration = token(pos + 1 + item.offset, item);
        if (decoration) add.push(decoration);
      }
    }
  });
}

/** The decorations after a redraw. */
export function settle(doc: Node, { decorations, remove, add }: Redraw): DecorationSet {
  if (!remove.length && !add.length) return decorations;
  // `remove` looks each decoration up in its node's list, so past 64 it is cheaper to build the
  // set again from what stays.
  if (remove.length <= 64) return decorations.remove(remove).add(doc, add);
  // `find` hands back copies, which keep the range and the spec: match what goes by those.
  const gone = new Map<string, Decoration[]>();
  for (const d of remove) gone.set(`${d.from}:${d.to}`, [...(gone.get(`${d.from}:${d.to}`) ?? []), d]);
  return DecorationSet.create(
    doc,
    decorations
      .find()
      .filter((d) => !gone.get(`${d.from}:${d.to}`)?.some((r) => r.spec === d.spec))
      .concat(add),
  );
}

/**
 * A code block as it was last highlighted with the live tokenizer: its language and text. It rides
 * in the spec of the block's node decoration, so it maps with the decorations and a block nothing
 * touched is never looked at.
 */
export interface Block {
  readonly language: string;
  readonly text: string;
}

/** Frees the Wasm of the tokenizers of states nothing holds any more, when no view did. */
const unreachable = new FinalizationRegistry<Map<LiveTokenizer, Block>>((owners) => {
  for (const live of owners.keys()) live.dispose();
});

/**
 * An editor's live tokenizers, each held for the `Block` whose text it has. A tokenizer is a cache,
 * as CodeMirror's parse context is beside the immutable tree its state keeps: highlighting a block
 * takes the tokenizer from the block it last saw, sends it the edit, and gives it to the block it
 * made. A state whose tokenizer went to another (a dry run, a state never shown) finds none and
 * makes a new one, so no state reads a tokenizer out of step with its text.
 */
export class Tokenizers {
  private held = new WeakMap<Block, LiveTokenizer>();
  private owners = new Map<LiveTokenizer, Block>();

  constructor() {
    unreachable.register(this, this.owners);
  }

  take(block: Block): LiveTokenizer | undefined {
    const live = this.held.get(block);
    if (live) {
      this.held.delete(block);
      this.owners.delete(live);
    }
    return live;
  }

  give(block: Block, live: LiveTokenizer) {
    this.held.set(block, live);
    this.owners.set(live, block);
  }

  /** Free the Wasm of every tokenizer whose block isn't in `keep`. */
  release(keep: ReadonlySet<Block>) {
    for (const [live, block] of this.owners) {
      if (keep.has(block)) continue;
      live.dispose();
      this.owners.delete(live);
      this.held.delete(block);
    }
  }

  get size() {
    return this.owners.size;
  }
}
