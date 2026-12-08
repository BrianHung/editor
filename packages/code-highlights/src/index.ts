import { addEffects, defineEffect, definePlugin, effectOf, type Extension, hasEffect } from "@editor-components/core";
import type * as Pierre from "@pierre/highlights";
import type {
  CodeToTokensBaseOptions,
  CodeToTokensOptions,
  LiveTextEdit,
  LiveTokenizer,
  Theme,
  ThemedToken,
  ThemeFamily,
  ThemeOptions,
} from "@pierre/highlights";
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
export type HighlightsOptions = Omit<CodeToTokensBaseOptions<string>, "lang"> & ThemeOptions;

/** `options` for highlighting `lang`, as `codeToTokens` and the live tokenizer take them. */
const withLanguage = (options: HighlightsOptions, lang: string): CodeToTokensOptions<Theme | ThemeFamily, string> => ({ ...options, lang });

/** One language's lexer, as `@pierre/highlights/langs/<name>` exports it. */
export type HighlightsLanguage = Pierre.Language;

/** Options for `defineCodeHighlights`. */
export interface CodeHighlightsOptions {
  /**
   * `@pierre/highlights`, or a function that imports it: the live tokenizer, which re-reads only
   * the lines an edit changes. A function is called the first time a code block has a language,
   * or, with `loadLanguage`, after the first paint, so its Wasm stays off it.
   */
  highlights: Highlights | (() => Promise<Highlights>);
  /**
   * One language's lexer, for highlighting code before `highlights` loads:
   * `(name) => import(\`@pierre/highlights/langs/${name}\`)`. Each block is highlighted once its
   * language arrives (about 20 KB, not the whole module). `highlights` then loads while the browser
   * is idle, or as soon as the cursor is in code; a read-only editor never fetches it.
   */
  loadLanguage?: (name: string) => Promise<HighlightsLanguage | { default: HighlightsLanguage }>;
  /**
   * Themes and other `codeToTokens` options. By default Pierre Light and Pierre Dark in one
   * `light-dark()` color, so the page's `color-scheme` picks one and switching needs no re-highlight.
   * `{ theme: cssVariablesTheme }` colors each token with a `--editor-code-*` variable instead.
   */
  options?: HighlightsOptions;
}

/**
 * One code block as it was last highlighted: its language and text, and its live tokenizer with the
 * revision it had in this state, or null when it was highlighted whole, before the tokenizer loaded.
 */
interface Block {
  live: LiveTokenizer | null;
  language: string;
  text: string;
  revision: number;
}

interface HighlightState {
  decorations: DecorationSet;
  /** By the block's position in this state's document. */
  blocks: Map<number, Block>;
  /** Code was edited before the live tokenizer loaded: it is wanted now. */
  edited: boolean;
}

/** What `codeToTokens` gives for one language before the live tokenizer is here. */
type Tokens = (code: string, language: string) => Pierre.TokensResult;

const key = new PluginKey<HighlightState>("code-highlights");
/** The live tokenizer has loaded: highlight every block with it. */
const loadedEffect = defineEffect<null>();
/** A language's tokens came before the live tokenizer: paint its blocks. */
const paintEffect = defineEffect<string>();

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

/** Where line `line` starts, from `lineStarts`. */
function lineStart(starts: readonly number[], line: number): number {
  const at = starts[line];
  if (at === undefined) throw new RangeError(`Line ${line} is past the block's ${starts.length - 1} lines.`);
  return at;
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

function codeHighlightsPlugin({ highlights, loadLanguage, options: given }: CodeHighlightsOptions): Plugin<HighlightState> {
  let pierre = typeof highlights === "function" ? null : highlights;
  let loading: Promise<Highlights> | null = null;
  let rootStyle: string | undefined;
  let defaults: HighlightsOptions | undefined;
  /** Languages asked of `loadLanguage`, and those it gave, ready to highlight a whole block. */
  const asked = new Set<string>();
  const painters = new Map<string, Tokens>();
  /** Every live tokenizer made, for freeing those no state of the view's holds: a state a view never shows keeps one too. */
  const made = new Set<LiveTokenizer>();
  /** Free the Wasm of each tokenizer `keep` doesn't hold. */
  const release = (keep: HighlightState | undefined) => {
    const held = new Set([...(keep?.blocks.values() ?? [])].map((block) => block.live));
    for (const live of made) {
      if (held.has(live)) continue;
      live.dispose();
      made.delete(live);
    }
  };
  /** The options. The default themes come with Pierre, or with the first language. */
  const options = (loaded: Highlights) => given ?? (defaults ??= defaultOptions(loaded));

  const supported = (language: string) => !!pierre && (pierre.isSupportedLanguage(language) || pierre.isRegisteredLanguage(language));
  const languageOf = (node: Node) => String(node.attrs.language ?? "").toLowerCase();

  /** The block's colors, once per theme: a node decoration with `--editor-code-theme-foreground` and `-background`. */
  function root(tokens?: Tokens) {
    if (rootStyle === undefined) {
      const result = pierre ? pierre.codeToTokens("", withLanguage(options(pierre), "text")) : tokens?.("", "text");
      if (!result) return undefined;
      const { fg, bg, rootStyle: style } = result;
      rootStyle = style || (fg && bg ? `--editor-code-theme-foreground:${fg};--editor-code-theme-background:${bg}` : "");
    }
    return rootStyle;
  }

  const token = (at: number, item: ThemedToken) => {
    const style = item.content && tokenStyle(item);
    return style ? Decoration.inline(at, at + item.content.length, { style, "data-code-token": "" }, { highlights: "token" }) : null;
  };

  /** Decorations for lines `[from, to)` of a block whose text starts at `start`. */
  function lineDecorations(live: LiveTokenizer, start: number, starts: number[], from: number, to: number) {
    const decorations: Decoration[] = [];
    for (let line = from; line < to; line++) {
      const lineFrom = start + lineStart(starts, line);
      for (const item of live.getLineTokens(line).tokens) {
        const decoration = token(lineFrom + item.offset, item);
        if (decoration) decorations.push(decoration);
      }
    }
    return decorations;
  }

  /** The block's tokenizer up to date with `text`, or a new one; null when its language has no lexer. */
  function tokenizer(
    previous: Block | undefined,
    node: Node,
    text: string,
  ): { block: Block; live: LiveTokenizer; fresh: boolean; lines: [number, number][] } | null {
    const language = languageOf(node);
    const loaded = pierre;
    if (!language || !loaded || !supported(language)) return null;
    let current = false;
    try {
      current = !!previous?.live && previous.language === language && previous.live.revision === previous.revision;
    } catch {
      // Disposed: this state's tokenizer went with a later one.
    }
    if (previous?.live && current) {
      const { live } = previous;
      if (previous.text === text) return { block: previous, live, fresh: false, lines: [] };
      const update = live.applyEdits([editBetween(previous.text, text)]);
      const lines = update.lineChanges.map((change): [number, number] => [change.newStartLine, change.newEndLine]);
      return { block: { ...previous, text, revision: update.revision }, live, fresh: false, lines };
    }
    const live = new loaded.LiveTokenizer({ ...withLanguage(options(loaded), language), code: text });
    made.add(live);
    return { block: { live, language, text, revision: live.revision }, live, fresh: true, lines: [[0, live.lineCount]] };
  }

  /** Bring the decorations in line with `doc`'s code blocks, keeping what didn't change. */
  function update(doc: Node, decorations: DecorationSet, mapped: Map<number, Block>, all: boolean, touched: [number, number][] = []): HighlightState {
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
      const starts = lineStarts(text);
      const lines = result.fresh ? result.lines : merge(result.lines.concat(replacedLines(touched, start, starts)));
      if (!lines.length) return;
      if (result.fresh) {
        // New, or a new language: everything in the block is redrawn.
        remove.push(...decorations.find(pos, pos + node.nodeSize).filter(wholeBlock));
        const style = root();
        if (style) add.push(Decoration.node(pos, pos + node.nodeSize, { style }, { highlights: "root" }));
      }
      for (const [from, to] of lines) {
        const lineFrom = start + lineStart(starts, from);
        const lineTo = start + lineStart(starts, Math.min(to, starts.length - 1));
        remove.push(...decorations.find(lineFrom, lineTo, isTokenSpec).filter((d) => d.from >= lineFrom && d.from < lineTo));
        add.push(...lineDecorations(result.live, start, starts, from, Math.min(to, starts.length - 1)));
      }
    });
    return settle(doc, decorations, blocks, remove, add, false);
  }

  /**
   * Before the live tokenizer is here: a block whose language just arrived is highlighted whole,
   * once; an edited block keeps its colors, mapped through the edit, and asks for the tokenizer.
   */
  function paint(doc: Node, decorations: DecorationSet, mapped: Map<number, Block>, painted: string | null, edited: boolean, initial = false): HighlightState {
    const blocks = new Map<number, Block>();
    const remove: Decoration[] = [];
    const add: Decoration[] = [];
    codeBlocks(doc, (node, pos) => {
      const text = node.textContent;
      const language = languageOf(node);
      const previous = mapped.get(pos);
      // Only an edit changes a block's text or language, or adds one: every block there at the start has an entry.
      if (!initial && (previous ? previous.language !== language || previous.text !== text : !!language)) edited = true;
      const tokens = language && language === painted ? painters.get(language) : undefined;
      if (tokens) {
        remove.push(...decorations.find(pos, pos + node.nodeSize).filter((d) => d.from >= pos && d.to <= pos + node.nodeSize));
        const style = root(tokens);
        if (style) add.push(Decoration.node(pos, pos + node.nodeSize, { style }, { highlights: "root" }));
        for (const line of tokens(text, language).tokens) {
          for (const item of line) {
            const decoration = token(pos + 1 + item.offset, item);
            if (decoration) add.push(decoration);
          }
        }
      }
      blocks.set(pos, { live: null, language, text, revision: 0 });
    });
    return settle(doc, decorations, blocks, remove, add, edited);
  }

  function settle(doc: Node, decorations: DecorationSet, blocks: Map<number, Block>, remove: Decoration[], add: Decoration[], edited: boolean): HighlightState {
    if (!remove.length && !add.length) return { decorations, blocks, edited };
    // `remove` looks each decoration up in its node's list, so past a few it is cheaper to build
    // the set again from what stays.
    if (remove.length <= 64) return { decorations: decorations.remove(remove).add(doc, add), blocks, edited };
    const gone = new Set(remove);
    const kept = decorations.find().filter((decoration) => !gone.has(decoration));
    return { decorations: DecorationSet.create(doc, kept.concat(add)), blocks, edited };
  }

  /**
   * The lines a replaced range covers. Mapping drops the decorations in a replaced range, so its
   * lines are drawn again even when the new text is the same as the old.
   */
  function replacedLines(touched: [number, number][], start: number, starts: number[]): [number, number][] {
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

  /** The ranges `tr` replaced, in its final document. */
  function touchedRanges(tr: Transaction): [number, number][] {
    const ranges: [number, number][] = [];
    tr.mapping.maps.forEach((map, i) => {
      const rest = tr.mapping.slice(i + 1);
      map.forEach((_oldFrom, _oldTo, from, to) => {
        ranges.push([rest.map(from, -1), rest.map(to, 1)]);
      });
    });
    return ranges;
  }

  function apply(tr: Transaction, value: HighlightState, state: EditorState): HighlightState {
    const loaded = hasEffect(tr, loadedEffect);
    const painted = effectOf(tr, paintEffect) ?? null;
    if (!tr.docChanged && !loaded && painted === null) return value;
    const decorations = value.decorations.map(tr.mapping, tr.doc);
    const mapped = new Map<number, Block>();
    for (const [pos, block] of value.blocks) {
      const result = tr.mapping.mapResult(pos, 1);
      if (!result.deleted) mapped.set(result.pos, block);
    }
    if (!pierre) return paint(state.doc, decorations, mapped, painted, value.edited);
    return update(state.doc, decorations, mapped, loaded, touchedRanges(tr));
  }

  return new Plugin<HighlightState>({
    key,
    state: {
      init: (_, state) =>
        pierre ? update(state.doc, DecorationSet.empty, new Map(), true) : paint(state.doc, DecorationSet.empty, new Map(), null, false, true),
      apply: (tr, value, _old, state) => apply(tr, value, state),
    },
    props: {
      decorations: (state) => key.getState(state)?.decorations,
    },
    view(view) {
      const languages = () => {
        const out = new Set<string>();
        codeBlocks(view.state.doc, (node) => {
          const language = languageOf(node);
          if (language) out.add(language);
        });
        return out;
      };
      let idle = false;
      let preload: (() => void) | null = null;
      const cursorInCode = () => view.hasFocus() && !!view.state.selection.$from.parent.type.spec.code;
      /** Once the first paint is done, load the live tokenizer while nothing else is happening. */
      const schedulePreload = () => {
        if (preload || pierre || !view.editable || !languages().size) return;
        const run = () => {
          idle = true;
          load();
        };
        if (typeof requestIdleCallback === "function") {
          const id = requestIdleCallback(run, { timeout: 2000 });
          preload = () => cancelIdleCallback(id);
        } else {
          const id = setTimeout(run, 200);
          preload = () => clearTimeout(id);
        }
      };
      const load = () => {
        if (pierre || loading || typeof highlights !== "function") return;
        // Without `loadLanguage`, the live tokenizer loads for any language. With it, once the page's
        // languages are painted and the browser is idle (when the editor can be edited), as soon as
        // the cursor is in code, or at the latest on the first edit to code.
        if (loadLanguage ? !(key.getState(view.state)?.edited || idle || cursorInCode()) : !languages().size) return;
        loading = highlights();
        loading.then(
          (module) => {
            pierre = module;
            if (!view.isDestroyed) view.dispatch(addEffects(view.state.tr, loadedEffect.of(null)));
          },
          () => {
            // Tried again on the next change.
            loading = null;
          },
        );
      };
      const first = () => {
        if (pierre || !loadLanguage) return;
        const painting: Promise<unknown>[] = [];
        for (const language of languages()) {
          if (asked.has(language)) continue;
          asked.add(language);
          const painted = painter(language, loadLanguage, given).then(
            (tokens) => {
              defaults ??= tokens.options;
              painters.set(language, tokens.tokens);
              if (!pierre && !view.isDestroyed) view.dispatch(addEffects(view.state.tr, paintEffect.of(language)));
            },
            // No lexer by that name, or offline: the block stays plain until the live tokenizer loads.
            () => {},
          );
          painting.push(painted);
        }
        if (painting.length) Promise.all(painting).then(() => !view.isDestroyed && schedulePreload());
      };
      first();
      load();
      return {
        update(view) {
          first();
          load();
          // Tokenizers of blocks that went, or of states the view skipped: free their Wasm.
          release(key.getState(view.state));
        },
        destroy() {
          preload?.();
          release(undefined);
        },
      };
    },
  });
}

/** Pierre's whole-block highlighter for one language, and the options it highlights with. */
async function painter(
  name: string,
  load: NonNullable<CodeHighlightsOptions["loadLanguage"]>,
  given: HighlightsOptions | undefined,
): Promise<{ tokens: Tokens; options: HighlightsOptions }> {
  const [core, module, options] = await Promise.all([import("@pierre/highlights/core"), load(name), given ?? pierreThemes()]);
  const language = "default" in module ? module.default : module;
  const themes = options.theme ? [options.theme] : Object.values(options.themes);
  const highlighter = await core.createHighlighter({ langs: [language], themes });
  return {
    options,
    tokens: (code, lang) => highlighter.codeToTokens(code, withLanguage(options, lang)),
  };
}

/** The default themes on their own, for highlighting before the module that has them loads. */
async function pierreThemes(): Promise<HighlightsOptions> {
  const [light, dark] = await Promise.all([import("@pierre/highlights/themes/pierre-light"), import("@pierre/highlights/themes/pierre-dark")]);
  return defaultOptions({ pierreLight: light.default, pierreDark: dark.default });
}

/** Pierre Light and Pierre Dark in one `light-dark()` color, or the CSS variables for a module without them. */
function defaultOptions({ pierreLight, pierreDark }: Pick<Highlights, "pierreLight" | "pierreDark">): HighlightsOptions {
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
 * a short one. A block with no language, or one Pierre has no lexer for, stays plain. Any node
 * whose spec has `code: true` is highlighted.
 */
export function defineCodeHighlights(options: CodeHighlightsOptions): Extension {
  return definePlugin(() => codeHighlightsPlugin(options));
}
