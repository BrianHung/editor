import { addEffects, changedMapping, changedRanges, defineEffect, effectOf, hasEffect } from "@editor-components/core";
import type { LiveTokenizer, ThemedToken } from "@pierre/highlights";
import type { Node } from "prosemirror-model";
import { type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { codeBlocks, editBetween, isTokenSpec, lineStart, lineStarts, merge, replacedLines, tokenStyle } from "./lines";
import { type CodeHighlightsOptions, type Highlights, type HighlightsOptions, withLanguage } from "./options";
import { defaultOptions, painter, type Tokens } from "./themes";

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

const key = new PluginKey<HighlightState>("code-highlights");
/** The live tokenizer has loaded: highlight every block with it. */
const loadedEffect = defineEffect<null>();
/** A language's tokens came before the live tokenizer: paint its blocks. */
const paintEffect = defineEffect<string>();

export function codeHighlightsPlugin({ highlights, loadLanguage, options: given }: CodeHighlightsOptions): Plugin<HighlightState> {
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

  function apply(tr: Transaction, value: HighlightState, state: EditorState): HighlightState {
    const loaded = hasEffect(tr, loadedEffect);
    const painted = effectOf(tr, paintEffect) ?? null;
    if (!tr.docChanged && !loaded && painted === null) return value;
    // Through `changedMapping`, so a binding's whole-document replace keeps what it didn't change.
    const mapping = changedMapping(tr);
    const decorations = value.decorations.map(mapping, tr.doc);
    const mapped = new Map<number, Block>();
    for (const [pos, block] of value.blocks) {
      const result = mapping.mapResult(pos, 1);
      if (!result.deleted) mapped.set(result.pos, block);
    }
    if (!pierre) return paint(state.doc, decorations, mapped, painted, value.edited);
    return update(
      state.doc,
      decorations,
      mapped,
      loaded,
      changedRanges([tr]).map(({ from, to }): [number, number] => [from, to]),
    );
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
