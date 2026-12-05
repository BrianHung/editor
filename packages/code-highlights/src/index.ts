import { definePlugin, type Extension } from "@editor-components/core";
import type * as Pierre from "@pierre/highlights";
import type { CodeToTokensBaseOptions, LiveTextEdit, LiveTokenizer, Theme, ThemedToken, ThemeFamily, ThemeOptions } from "@pierre/highlights";
import type { Node } from "prosemirror-model";
import { type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";

/**
 * What the plugin uses of `@pierre/highlights`: pass the module, `import * as highlights from "@pierre/highlights"`.
 * The default themes, Pierre Light and Pierre Dark, come from the module too, so they load with it.
 */
export type Highlights = Pick<typeof Pierre, "LiveTokenizer" | "codeToTokens" | "isSupportedLanguage" | "isRegisteredLanguage"> &
  Partial<Pick<typeof Pierre, "pierreLight" | "pierreDark">>;

/** `codeToTokens`'s options without `lang`, which comes from the block: `theme` for one theme, `themes` for several. */
export type HighlightsOptions = Omit<CodeToTokensBaseOptions<string>, "lang"> & ThemeOptions<Theme | ThemeFamily | string>;

/** Options for `defineCodeHighlights`. */
export interface CodeHighlightsOptions {
  /**
   * `@pierre/highlights`, or a function that imports it. A function is called the first time a
   * code block has a language, so its Wasm stays off the first paint.
   */
  highlights: Highlights | (() => Promise<Highlights>);
  /**
   * Themes and other `codeToTokens` options. By default Pierre Light and Pierre Dark in one
   * `light-dark()` color, so the page's `color-scheme` picks one and switching needs no re-highlight.
   * `{ theme: cssVariablesTheme }` colors each token with a `--editor-code-*` variable instead.
   */
  options?: HighlightsOptions;
}

/** One code block's tokenizer, and the text and revision it had in this state. */
interface Block {
  live: LiveTokenizer;
  language: string;
  text: string;
  revision: number;
}

interface HighlightState {
  decorations: DecorationSet;
  /** By the block's position in this state's document. */
  blocks: Map<number, Block>;
}

const key = new PluginKey<HighlightState>("code-highlights");
const LOADED = "code-highlights-loaded";

// Shiki's `fontStyle` flags.
const ITALIC = 1;
const BOLD = 2;
const UNDERLINE = 4;
const STRIKETHROUGH = 8;

// Equal runs share one `htmlStyle` object, so each is stringified once.
const styleCache = new WeakMap<Record<string, string>, string>();

function tokenStyle(token: ThemedToken): string {
  const { htmlStyle } = token;
  if (htmlStyle) {
    let style = styleCache.get(htmlStyle);
    if (style === undefined) {
      style = Object.entries(htmlStyle)
        .map(([name, value]) => `${name}:${value}`)
        .join(";");
      styleCache.set(htmlStyle, style);
    }
    return style;
  }
  const flags = token.fontStyle ?? 0;
  const lines = [flags & UNDERLINE && "underline", flags & STRIKETHROUGH && "line-through"].filter(Boolean);
  return [
    token.color && `color:${token.color}`,
    flags & ITALIC && "font-style:italic",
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

/** The one replacement that turns `before` into `after`, in `before`'s lines and columns. */
function editBetween(before: string, after: string): LiveTextEdit {
  let start = 0;
  const shorter = Math.min(before.length, after.length);
  while (start < shorter && before.charCodeAt(start) === after.charCodeAt(start)) start++;
  let end = 0;
  while (end < shorter - start && before.charCodeAt(before.length - 1 - end) === after.charCodeAt(after.length - 1 - end)) end++;
  const position = (offset: number) => {
    const lineStart = before.lastIndexOf("\n", offset - 1) + 1;
    let line = 0;
    for (let i = before.indexOf("\n"); i !== -1 && i < offset; i = before.indexOf("\n", i + 1)) line++;
    return { line, character: offset - lineStart };
  };
  return { range: { start: position(start), end: position(before.length - end) }, newText: after.slice(start, after.length - end) };
}

const isTokenSpec = (spec: { highlights?: string }) => spec.highlights === "token";

function codeBlocks(doc: Node, each: (node: Node, pos: number) => void) {
  doc.descendants((node, pos) => {
    if (node.type.spec.code && node.isTextblock) each(node, pos);
    return !node.isTextblock;
  });
}

/** The plugin, for an editor not built with `@editor-components/core`. */
export function codeHighlightsPlugin({ highlights, options: given }: CodeHighlightsOptions): Plugin<HighlightState> {
  let pierre = typeof highlights === "function" ? null : highlights;
  let loading: Promise<Highlights> | null = null;
  let rootStyle: string | undefined;
  let defaults: HighlightsOptions | undefined;
  /** The options, once Pierre is here: the default themes come with it. */
  const options = () => given ?? (defaults ??= defaultOptions(pierre!));

  const supported = (language: string) => !!pierre && (pierre.isSupportedLanguage(language) || pierre.isRegisteredLanguage(language));

  /** The block's colors, once per theme: a node decoration with `--prosemirror-highlight` and `-bg`. */
  function root() {
    if (rootStyle === undefined && pierre) {
      const { fg, bg, rootStyle: style } = pierre.codeToTokens("", { ...options(), lang: "text" } as Parameters<Highlights["codeToTokens"]>[1]);
      rootStyle = style || (fg && bg ? `--prosemirror-highlight:${fg};--prosemirror-highlight-bg:${bg}` : "");
    }
    return rootStyle;
  }

  /** Decorations for lines `[from, to)` of a block whose text starts at `start`. */
  function lineDecorations(live: LiveTokenizer, start: number, starts: number[], from: number, to: number) {
    const decorations: Decoration[] = [];
    for (let line = from; line < to; line++) {
      const lineStart = start + starts[line]!;
      for (const token of live.getLineTokens(line).tokens) {
        const style = token.content && tokenStyle(token);
        if (!style) continue;
        const at = lineStart + token.offset;
        decorations.push(Decoration.inline(at, at + token.content.length, { style, class: "highlights" }, { highlights: "token" }));
      }
    }
    return decorations;
  }

  /** The block's tokenizer up to date with `text`, or a new one; null when its language has no lexer. */
  function tokenizer(previous: Block | undefined, node: Node, text: string): { block: Block; fresh: boolean; lines: [number, number][] } | null {
    const language = String(node.attrs.language ?? "").toLowerCase();
    if (!language || !supported(language)) return null;
    let current = false;
    try {
      current = !!previous && previous.language === language && previous.live.revision === previous.revision;
    } catch {
      // Disposed: this state's tokenizer went with a later one.
    }
    if (previous && current) {
      if (previous.text === text) return { block: previous, fresh: false, lines: [] };
      const update = previous.live.applyEdits([editBetween(previous.text, text)]);
      const lines = update.lineChanges.map((change): [number, number] => [change.newStartLine, change.newEndLine]);
      return { block: { ...previous, text, revision: update.revision }, fresh: false, lines };
    }
    const live = new pierre!.LiveTokenizer({ ...options(), lang: language, code: text } as ConstructorParameters<Highlights["LiveTokenizer"]>[0]);
    return { block: { live, language, text, revision: live.revision }, fresh: true, lines: [[0, live.lineCount]] };
  }

  /** Bring the decorations in line with `doc`'s code blocks, keeping what didn't change. */
  function update(doc: Node, decorations: DecorationSet, mapped: Map<number, Block>, all: boolean): HighlightState {
    const blocks = new Map<number, Block>();
    const remove: Decoration[] = [];
    const add: Decoration[] = [];
    codeBlocks(doc, (node, pos) => {
      const text = node.textContent;
      const previous = mapped.get(pos);
      const result = tokenizer(all ? undefined : previous, node, text);
      const start = pos + 1;
      const wholeBlock = (decoration: Decoration) => decoration.from >= pos && decoration.to <= pos + node.nodeSize;
      if (!result) {
        remove.push(...decorations.find(pos, pos + node.nodeSize).filter(wholeBlock));
        return;
      }
      blocks.set(pos, result.block);
      if (!result.lines.length) return;
      const starts = lineStarts(text);
      if (result.fresh) {
        // New, or a new language: everything in the block is redrawn.
        remove.push(...decorations.find(pos, pos + node.nodeSize).filter(wholeBlock));
        const style = root();
        if (style) add.push(Decoration.node(pos, pos + node.nodeSize, { style }, { highlights: "root" }));
      }
      for (const [from, to] of result.lines) {
        const lineFrom = start + starts[from]!;
        const lineTo = start + starts[Math.min(to, starts.length - 1)]!;
        remove.push(...decorations.find(lineFrom, lineTo, isTokenSpec).filter((d) => d.from >= lineFrom && d.from < lineTo));
        add.push(...lineDecorations(result.block.live, start, starts, from, Math.min(to, starts.length - 1)));
      }
    });
    if (!remove.length && !add.length) return { decorations, blocks };
    // `remove` looks each decoration up in its node's list, so past a few it is cheaper to build
    // the set again from what stays.
    if (remove.length <= 64) return { decorations: decorations.remove(remove).add(doc, add), blocks };
    const gone = new Set(remove);
    const kept = decorations.find().filter((decoration) => !gone.has(decoration));
    return { decorations: DecorationSet.create(doc, kept.concat(add)), blocks };
  }

  function apply(tr: Transaction, value: HighlightState, state: EditorState): HighlightState {
    const loaded = tr.getMeta(LOADED) === true;
    if (!tr.docChanged && !loaded) return value;
    if (!pierre) return value;
    const decorations = value.decorations.map(tr.mapping, tr.doc);
    const mapped = new Map<number, Block>();
    for (const [pos, block] of value.blocks) {
      const result = tr.mapping.mapResult(pos, 1);
      if (!result.deleted) mapped.set(result.pos, block);
    }
    return update(state.doc, decorations, mapped, loaded);
  }

  return new Plugin<HighlightState>({
    key,
    state: {
      init: (_, state) => (pierre ? update(state.doc, DecorationSet.empty, new Map(), true) : { decorations: DecorationSet.empty, blocks: new Map() }),
      apply: (tr, value, _old, state) => apply(tr, value, state),
    },
    props: {
      decorations: (state) => key.getState(state)?.decorations,
    },
    view(view) {
      const load = () => {
        if (pierre || loading || typeof highlights !== "function") return;
        let wanted = false;
        codeBlocks(view.state.doc, (node) => {
          wanted ||= !!node.attrs.language;
        });
        if (!wanted) return;
        loading = highlights();
        loading.then(
          (module) => {
            pierre = module;
            if (!view.isDestroyed) view.dispatch(view.state.tr.setMeta(LOADED, true));
          },
          () => {
            // Tried again on the next change.
            loading = null;
          },
        );
      };
      load();
      return {
        update(view, previous) {
          load();
          // Tokenizers of blocks that went: free their Wasm.
          const before = key.getState(previous)?.blocks;
          const now = new Set([...(key.getState(view.state)?.blocks.values() ?? [])].map((block) => block.live));
          for (const block of before?.values() ?? []) if (!now.has(block.live)) block.live.dispose();
        },
        destroy() {
          for (const block of key.getState(view.state)?.blocks.values() ?? []) block.live.dispose();
        },
      };
    },
  });
}

/** Pierre Light and Pierre Dark in one `light-dark()` color, or the CSS variables for a module without them. */
function defaultOptions({ pierreLight, pierreDark }: Highlights): HighlightsOptions {
  if (!pierreLight || !pierreDark) return { theme: cssVariablesTheme };
  return { themes: { light: pierreLight, dark: pierreDark }, defaultColor: "light-dark()" };
}

/**
 * Each token's color, as the `--editor-code-*` variable it reads, and the color it falls back to
 * without one: Pierre Light's and Pierre Dark's, in `light-dark()`. `text` is code no token matched.
 */
export const codeTokens = {
  text: "currentColor",
  comment: "#737373",
  keyword: "light-dark(#d32a61, #ff678d)",
  operator: "#08c0ef",
  punctuation: "#636363",
  string: "light-dark(#199f43, #5ecc71)",
  regex: "light-dark(#17a5af, #64d1db)",
  number: "light-dark(#1ca1c7, #68cdf2)",
  constant: "light-dark(#d5a910, #ffd452)",
  function: "light-dark(#693acf, #9d6afb)",
  type: "light-dark(#a631be, #d568ea)",
  variable: "light-dark(#d47628, #ffa359)",
  property: "light-dark(#d47628, #ffa359)",
  attribute: "light-dark(#18a46c, #60d199)",
  tag: "light-dark(#d5512f, #ff855e)",
} as const;

/** A token in `codeTokens`. */
export type CodeToken = keyof typeof codeTokens;

// Pierre's scopes to tokens. A dotted scope not listed takes its parent's (`keyword.control`, `keyword`);
// the rest are listed as `text`, since Pierre gives an unlisted one `--editor-code-foreground`.
type Scope = CodeToken | { color: CodeToken; font_style?: string; font_weight?: number };
const scopes: [scope: string, token: Scope][] = [
  ["attribute", "attribute"],
  ["boolean", "number"],
  ["comment", "comment"],
  ["constant", "constant"],
  ["constructor", "type"],
  ["diff.minus", "keyword"],
  ["diff.plus", "string"],
  ["embedded", "text"],
  ["emphasis", { color: "text", font_style: "italic" }],
  ["emphasis.strong", { color: "text", font_weight: 700 }],
  ["emphasis.strong.italic", { color: "text", font_style: "italic", font_weight: 700 }],
  ["enum", "type"],
  ["function", "function"],
  ["hint", "comment"],
  ["keyword", "keyword"],
  ["keyword.operator", "operator"],
  ["label", "constant"],
  ["link_text", "text"],
  ["link_uri", "string"],
  ["markup", "text"],
  ["namespace", "type"],
  ["number", "number"],
  ["operator", "operator"],
  ["predictive", "comment"],
  ["preproc", "keyword"],
  ["primary", "text"],
  ["property", "property"],
  ["punctuation", "punctuation"],
  ["selector", "tag"],
  ["string", "string"],
  ["string.escape", "regex"],
  ["string.regex", "regex"],
  ["string.special.symbol", "constant"],
  ["tag", "tag"],
  ["tag.component.jsx", "type"],
  ["text", "text"],
  ["title", { color: "keyword", font_weight: 700 }],
  ["type", "type"],
  ["variable", "variable"],
  ["variable.special", "keyword"],
  ["variant", "constant"],
];

/**
 * A theme whose every color is a CSS variable, `var(--editor-code-keyword, …)`, falling back to
 * `codeTokens`. Set the variables on any ancestor of the editor to restyle its code, per editor or
 * per color scheme, with no re-highlight.
 */
export const cssVariablesTheme: Theme = {
  name: "Editor code tokens",
  appearance: "light",
  cssVariables: { prefix: "--editor-code-", defaults: codeTokens },
  // Code that no scope matched reads `text`; `background` is the code block's own token.
  style: {
    foreground: "text",
    background: "background",
    syntax: Object.fromEntries(scopes.map(([scope, token]) => [scope, typeof token === "string" ? { color: token } : token])),
  },
};

/**
 * Highlights code blocks in their `language` with `@pierre/highlights`, as decorations: the
 * document is untouched. Each block keeps a live tokenizer that is sent only the edit, and only the
 * lines it re-tokenizes get new decorations, so typing in a long block costs about the same as in
 * a short one. A block with no language, or one Pierre has no lexer for, stays plain.
 */
export function defineCodeHighlights(options: CodeHighlightsOptions): Extension {
  return definePlugin(() => codeHighlightsPlugin(options));
}
