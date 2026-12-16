import type { Node } from "prosemirror-model";
import { Decoration, DecorationSet } from "prosemirror-view";
import { codeBlocks, editBetween, lineStart, lineStarts, merge, replacedLines, textblocksTouched, tokenStyle } from "./lines";
import type { CodeHighlighter, CodeHighlightsOptions, HighlightedToken, HighlightsOptions } from "./options";
import { withLanguage } from "./options";
import type { Tokens } from "./themes";
import type { Block, Tokenizers } from "./tokenizers";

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
