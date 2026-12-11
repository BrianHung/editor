import { effectsOf, addEffects, changedMapping, changedRanges, defineEffect, effectOf } from "@editor-components/core";
import type { LiveTokenizer, ThemedToken } from "@pierre/highlights";
import type { Node } from "prosemirror-model";
import { Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { codeBlocks, codeBlocksTouched, editBetween, lineStart, lineStarts, merge, replacedLines, tokenStyle } from "./lines";
import { type CodeHighlightsOptions, type Highlights, type HighlightsOptions, withLanguage } from "./options";
import { defaultOptions, painter, type Tokens } from "./themes";

/**
 * A code block as it was last highlighted with the live tokenizer: its language and text. It rides
 * in the spec of the block's node decoration, so it maps with the decorations and a block nothing
 * touched is never looked at.
 */
interface Block {
  readonly language: string;
  readonly text: string;
}

interface HighlightState {
  /** The token decorations, and a node decoration per highlighted block carrying its `Block`. */
  decorations: DecorationSet;
  /** Pierre, once it is here. */
  pierre: Highlights | null;
  /** While Pierre isn't here: the languages of the code blocks, for `loadLanguage`. */
  languages: ReadonlySet<string>;
  /** Code was edited before Pierre loaded: it is wanted now. */
  edited: boolean;
  /** This editor's live tokenizers, made with its first state and handed on to the next. */
  tokenizers: Tokenizers;
}

/** One update to the decorations: the set as mapped, and what goes from it and comes into it. */
interface Redraw {
  readonly decorations: DecorationSet;
  readonly remove: Decoration[];
  readonly add: Decoration[];
}

interface RootSpec {
  highlights: "root";
  /** Null for a block painted whole, before Pierre loaded. */
  block: Block | null;
}

const key = new PluginKey<HighlightState>("code-highlights");
/** Pierre has loaded: highlight every block with it. */
const loadedEffect = defineEffect<Highlights>({ set: true });
/** A language's tokens came before Pierre: paint its blocks. */
const paintEffect = defineEffect<{ language: string; tokens: Tokens }>();

const isToken = (spec: { highlights?: string }) => spec.highlights === "token";
/** The `Block` a block's node decoration carries; null for one painted before Pierre. */
const blockOf = (root: Decoration | undefined): Block | null => root?.spec.block ?? null;
const isRoot = (spec: { highlights?: string }) => spec.highlights === "root";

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
class Tokenizers {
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

/**
 * The plugin. It is made once per schema and shared by every editor made from the extension, so
 * its closure holds only what loads once and never changes: Pierre, and each language's painter.
 * An editor's tokenizers are in its state, and its timers in its plugin view.
 */
export function codeHighlightsPlugin({ highlights, loadLanguage, options: given }: CodeHighlightsOptions): Plugin<HighlightState> {
  let loading: Promise<Highlights> | null = null;
  /** Pierre, loaded once for every editor, and again after a failed load. */
  const loadPierre = () => {
    if (typeof highlights !== "function") return Promise.resolve(highlights);
    if (!loading) {
      const started = highlights();
      loading = started;
      started.catch(() => {
        if (loading === started) loading = null;
      });
    }
    return loading;
  };
  /** Each language's painter, loaded once for every editor. */
  const painters = new Map<string, Promise<Awaited<ReturnType<typeof painter>>>>();
  const painterOf = (language: string, load: NonNullable<CodeHighlightsOptions["loadLanguage"]>) => {
    let made = painters.get(language);
    if (!made) painters.set(language, (made = painter(language, load, given)));
    return made;
  };
  let rootStyle: string | undefined;
  let defaults: HighlightsOptions | undefined;
  /** The options. The default themes come with Pierre, or with the first language. */
  const options = (loaded: Highlights) => given ?? (defaults ??= defaultOptions(loaded));

  const supported = (loaded: Highlights, language: string) => loaded.isSupportedLanguage(language) || loaded.isRegisteredLanguage(language);
  const languageOf = (node: Node) => String(node.attrs.language ?? "").toLowerCase();

  /** The block's colors, once per theme: `--editor-code-theme-foreground` and `-background`. */
  function root(from: Highlights | Tokens) {
    if (rootStyle === undefined) {
      const { fg, bg, rootStyle: style } = typeof from === "function" ? from("", "text") : from.codeToTokens("", withLanguage(options(from), "text"));
      rootStyle = style || (fg && bg ? `--editor-code-theme-foreground:${fg};--editor-code-theme-background:${bg}` : "");
    }
    return rootStyle;
  }

  const rootDecoration = (node: Node, pos: number, block: Block | null, style: string) =>
    Decoration.node(pos, pos + node.nodeSize, style ? { style } : {}, { highlights: "root", block } satisfies RootSpec);

  const token = (at: number, item: ThemedToken) => {
    const style = item.content && tokenStyle(item);
    return style ? Decoration.inline(at, at + item.content.length, { style, "data-code-token": "" }, { highlights: "token" }) : null;
  };

  /** The node decoration of the block at `pos`, if it is highlighted. */
  const rootAt = (decorations: DecorationSet, node: Node, pos: number) =>
    decorations.find(pos, pos + node.nodeSize, isRoot).find((d) => d.from === pos && d.to === pos + node.nodeSize);

  const inBlock = (decorations: DecorationSet, node: Node, pos: number) =>
    decorations.find(pos, pos + node.nodeSize).filter((d) => d.from >= pos && d.to <= pos + node.nodeSize);

  /**
   * Highlight the block at `pos` again, as far as it changed from the `Block` its decoration
   * carries: a block of the same language sends its tokenizer the edit and redraws the lines it
   * re-tokenized, and those the `touched` ranges cover (mapping dropped their decorations); any other
   * is tokenized whole. With `touched` null, it is tokenized whole whatever it was.
   */
  function highlight(
    loaded: Highlights,
    tokenizers: Tokenizers,
    node: Node,
    pos: number,
    touched: readonly [number, number][] | null,
    { decorations, remove, add }: Redraw,
  ) {
    const language = languageOf(node);
    const text = node.textContent;
    const previousRoot = rootAt(decorations, node, pos);
    const previous = touched ? blockOf(previousRoot) : null;
    if (!language || !supported(loaded, language)) {
      if (previousRoot) remove.push(...inBlock(decorations, node, pos));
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
        add.push(rootDecoration(node, pos, block, root(loaded)));
      }
    } else {
      // New, of a new language, or its tokenizer gone with another state: drawn whole.
      if (previous) tokenizers.take(previous)?.dispose();
      live = new loaded.LiveTokenizer({ ...withLanguage(options(loaded), language), code: text });
      lines = [[0, starts.length - 1]];
      remove.push(...inBlock(decorations, node, pos));
      add.push(rootDecoration(node, pos, block, root(loaded)));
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

  /** Paint the blocks of `language` whole, from the tokens `loadLanguage` gave, before Pierre is here. */
  function paint(doc: Node, language: string, tokens: Tokens, { decorations, remove, add }: Redraw) {
    codeBlocks(doc, (node, pos) => {
      if (languageOf(node) !== language) return;
      remove.push(...inBlock(decorations, node, pos));
      add.push(rootDecoration(node, pos, null, root(tokens)));
      for (const line of tokens(node.textContent, language).tokens) {
        for (const item of line) {
          const decoration = token(pos + 1 + item.offset, item);
          if (decoration) add.push(decoration);
        }
      }
    });
  }

  function settle(doc: Node, { decorations, remove, add }: Redraw): DecorationSet {
    if (!remove.length && !add.length) return decorations;
    // `remove` looks each decoration up in its node's list, so past a few it is cheaper to build
    // the set again from what stays.
    if (remove.length <= 64) return decorations.remove(remove).add(doc, add);
    const gone = new Set(remove);
    return DecorationSet.create(
      doc,
      decorations
        .find()
        .filter((d) => !gone.has(d))
        .concat(add),
    );
  }

  function init(doc: Node): HighlightState {
    const languages = new Set<string>();
    const tokenizers = new Tokenizers();
    const redraw: Redraw = { decorations: DecorationSet.empty, remove: [], add: [] };
    const pierre = typeof highlights === "function" ? null : highlights;
    codeBlocks(doc, (node, pos) => {
      if (pierre) highlight(pierre, tokenizers, node, pos, null, redraw);
      else if (languageOf(node)) languages.add(languageOf(node));
    });
    return { decorations: DecorationSet.create(doc, redraw.add), pierre, languages, edited: false, tokenizers };
  }

  function apply(tr: Transaction, value: HighlightState): HighlightState {
    const loaded = effectOf(tr, loadedEffect);
    const painted = effectsOf(tr, paintEffect).at(-1);
    if (!tr.docChanged && !loaded && !painted) return value;
    // Through `changedMapping`, so a binding's whole-document replace keeps what it didn't change.
    const redraw: Redraw = { decorations: value.decorations.map(changedMapping(tr), tr.doc), remove: [], add: [] };
    const touched = changedRanges([tr]).map(({ from, to }): [number, number] => [from, to]);
    const { tokenizers } = value;
    const pierre = value.pierre ?? loaded ?? null;
    if (pierre) {
      if (!value.pierre) codeBlocks(tr.doc, (node, pos) => highlight(pierre, tokenizers, node, pos, null, redraw));
      else codeBlocksTouched(tr.doc, touched, (node, pos) => highlight(pierre, tokenizers, node, pos, touched, redraw));
      return { decorations: settle(tr.doc, redraw), pierre, languages: value.languages, edited: false, tokenizers };
    }
    // Before Pierre: an edited block keeps its colors, mapped through the edit, and asks for it.
    let { languages, edited } = value;
    codeBlocksTouched(tr.doc, touched, (node) => {
      edited = true;
      const language = languageOf(node);
      if (language && !languages.has(language)) languages = new Set(languages).add(language);
    });
    if (painted) paint(tr.doc, painted.language, painted.tokens, redraw);
    return { decorations: settle(tr.doc, redraw), pierre: null, languages, edited, tokenizers };
  }

  /** Free the tokenizers no block of the view's state holds: of blocks that went, or of states never shown. */
  function release(state: HighlightState, all = false) {
    const keep = new Set<Block>();
    if (!all)
      for (const root of state.decorations.find(undefined, undefined, isRoot)) {
        const block = blockOf(root);
        if (block) keep.add(block);
      }
    state.tokenizers.release(keep);
  }

  return new Plugin<HighlightState>({
    key,
    state: {
      init: (_, state) => init(state.doc),
      apply: (tr, value) => apply(tr, value),
    },
    props: {
      decorations: (state) => key.getState(state)?.decorations,
    },
    view(view) {
      const current = () => key.getState(view.state);
      const languages = () => current()?.languages ?? new Set<string>();
      const pierre = () => current()?.pierre ?? null;
      /** Languages this editor asked to paint. */
      const asked = new Set<string>();
      let idle = false;
      let waiting = false;
      let preload: (() => void) | null = null;
      /** A sweep of unused tokenizers, once typing pauses. */
      let sweep: ReturnType<typeof setTimeout> | null = null;
      const cursorInCode = () => view.hasFocus() && !!view.state.selection.$from.parent.type.spec.code;
      /** Once the first paint is done, load Pierre while nothing else is happening. */
      const schedulePreload = () => {
        if (preload || pierre() || !view.editable || !languages().size) return;
        const run = () => {
          idle = true;
          load();
        };
        const win = view.dom.ownerDocument.defaultView;
        if (win && typeof win.requestIdleCallback === "function") {
          const id = win.requestIdleCallback(run, { timeout: 2000 });
          preload = () => win.cancelIdleCallback(id);
        } else {
          const id = setTimeout(run, 200);
          preload = () => clearTimeout(id);
        }
      };
      const load = () => {
        if (pierre() || waiting || typeof highlights !== "function") return;
        // Without `loadLanguage`, Pierre loads for any language. With it, once the page's languages
        // are painted and the browser is idle (when the editor can be edited), as soon as the cursor
        // is in code, or at the latest on the first edit to code.
        if (loadLanguage ? !(current()?.edited || idle || cursorInCode()) : !languages().size) return;
        waiting = true;
        loadPierre().then(
          (module) => {
            waiting = false;
            if (!view.isDestroyed && !pierre()) view.dispatch(addEffects(view.state.tr, loadedEffect.of(module)));
          },
          () => {
            // Tried again on the next change.
            waiting = false;
          },
        );
      };
      const first = () => {
        if (pierre() || !loadLanguage) return;
        const painting: Promise<unknown>[] = [];
        for (const language of languages()) {
          if (asked.has(language)) continue;
          asked.add(language);
          const painted = painterOf(language, loadLanguage).then(
            ({ tokens, options }) => {
              defaults ??= options;
              if (!pierre() && !view.isDestroyed) view.dispatch(addEffects(view.state.tr, paintEffect.of({ language, tokens })));
            },
            // No lexer by that name, or offline: the block stays plain until Pierre loads.
            () => {},
          );
          painting.push(painted);
        }
        if (painting.length) Promise.all(painting).then(() => !view.isDestroyed && schedulePreload());
      };
      first();
      load();
      return {
        update(view, prev) {
          first();
          load();
          const state = current();
          if (view.state.doc === prev.doc || !state?.tokenizers.size) return;
          if (sweep) clearTimeout(sweep);
          sweep = setTimeout(() => {
            sweep = null;
            const now = current();
            if (!view.isDestroyed && now) release(now);
          }, 1000);
        },
        destroy() {
          preload?.();
          if (sweep) clearTimeout(sweep);
          const state = current();
          if (state) release(state, true);
        },
      };
    },
  });
}
