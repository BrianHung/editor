import { StateEffect, changedMapping, changedRanges, effectsIn, isInCode, mode, skipHistory } from "@editor-components/core";

import type { Node } from "prosemirror-model";
import { type EditorState, Plugin, PluginKey, type PluginView, type Transaction } from "prosemirror-state";
import { DecorationSet, type EditorView } from "prosemirror-view";
import {
  blockOf,
  highlight,
  isRoot,
  languageOf,
  paint,
  type Redraw,
  settle,
  type Theme,
  themeOf,
  unhighlight,
  unpaint,
  codeBlocks,
  codeBlocksTouched,
  type Block,
  Tokenizers,
} from "./draw";
import type { CodeHighlighter, CodeHighlightsOptions, HighlightsOptions } from "./options";
import { optionsFor, painter, type Tokens } from "./themes";

interface HighlightState {
  /** The token decorations, and a node decoration per highlighted block carrying its `Block`. */
  decorations: DecorationSet;
  /** Pierre, once it is here. */
  pierre: CodeHighlighter | null;
  /** Null until Pierre or a language's tokens are here. */
  theme: Theme | null;
  /** While Pierre isn't here: the languages of the code blocks, for `loadLanguage`. */
  languages: ReadonlySet<string>;
  /** Code was edited before Pierre loaded: it is wanted now. */
  edited: boolean;
  /** This editor's live tokenizers, made with its first state and handed on to the next. */
  tokenizers: Tokenizers;
  /**
   * The options it was drawn with. A reconfigure keeps the state but brings other options, which
   * it is drawn again with.
   */
  config: CodeHighlightsOptions;
}

const key = new PluginKey<HighlightState>("code-highlights");
/** Pierre has loaded: highlight every block with it. */
const loadedEffect = StateEffect.define<CodeHighlighter>({ name: "loadedEffect" });
/** A language's tokens came before Pierre, with the options they were made with: paint its blocks. */
const paintEffect = StateEffect.define<{ language: string; tokens: Tokens; options: HighlightsOptions }>({ name: "paintEffect" });

function init(doc: Node, config: CodeHighlightsOptions, tokenizers = new Tokenizers()): HighlightState {
  const { highlighter: highlights, theme, guessLanguage: guess } = config;
  if (typeof highlights !== "function") {
    const highlighter = { pierre: highlights, theme: themeOf(highlights, optionsFor(theme, highlights)), tokenizers, guess };
    const redraw: Redraw = { decorations: DecorationSet.empty, remove: [], add: [] };
    codeBlocks(doc, (node, pos) => highlight(highlighter, node, pos, null, redraw));
    return {
      decorations: DecorationSet.create(doc, redraw.add),
      pierre: highlights,
      theme: highlighter.theme,
      languages: new Set(),
      edited: false,
      tokenizers,
      config,
    };
  }
  const languages = new Set<string>();
  codeBlocks(doc, (node) => {
    const language = languageOf(node, guess);
    if (language) languages.add(language);
  });
  return { decorations: DecorationSet.empty, pierre: null, theme: null, languages, edited: false, tokenizers, config };
}

/**
 * The state for options another configuration brought: drawn again from scratch with them, with
 * Pierre if it is here, keeping the tokenizers, which it frees as blocks no longer hold them.
 */
function reconfigured(doc: Node, value: HighlightState, config: CodeHighlightsOptions): HighlightState {
  return init(doc, value.pierre ? { ...config, highlighter: value.pierre } : config, value.tokenizers);
}

function apply(tr: Transaction, previous: HighlightState, config: CodeHighlightsOptions): HighlightState {
  const value = previous.config === config ? previous : reconfigured(tr.before, previous, config);
  const { guessLanguage: guess } = config;
  let { pierre, theme } = value;
  const painted: { language: string; tokens: Tokens }[] = [];
  for (const effect of effectsIn(tr)) {
    if (effect.is(loadedEffect)) {
      pierre ??= effect.value;
      theme ??= themeOf(effect.value, optionsFor(config.theme, effect.value));
    } else if (effect.is(paintEffect)) {
      theme ??= themeOf(effect.value.tokens, effect.value.options);
      painted.push(effect.value);
    }
  }
  if (!tr.docChanged && pierre === value.pierre && !painted.length) return value;
  // Through `changedMapping`, so a binding's whole-document replace keeps what it didn't change.
  const redraw: Redraw = { decorations: value.decorations.map(changedMapping(tr), tr.doc), remove: [], add: [] };
  const touched = changedRanges([tr]).map(({ from, to }): [number, number] => [from, to]);
  const { tokenizers } = value;
  unhighlight(tr.doc, touched, redraw);
  if (pierre && theme) {
    const highlighter = { pierre, theme, tokenizers, guess };
    if (!value.pierre) codeBlocks(tr.doc, (node, pos) => highlight(highlighter, node, pos, null, redraw));
    else codeBlocksTouched(tr.doc, touched, (node, pos) => highlight(highlighter, node, pos, touched, redraw));
    return { decorations: settle(tr.doc, redraw), pierre, theme, languages: value.languages, edited: false, tokenizers, config };
  }
  // Before Pierre: an edited block keeps its colors, mapped through the edit, and asks for it.
  let { languages, edited } = value;
  codeBlocksTouched(tr.doc, touched, (node, pos) => {
    edited = true;
    unpaint(node, pos, redraw, guess);
    const language = languageOf(node, guess);
    if (language && !languages.has(language)) languages = new Set(languages).add(language);
  });
  if (theme) for (const { language, tokens } of painted) paint(tr.doc, language, tokens, theme, redraw, guess);
  return { decorations: settle(tr.doc, redraw), pierre: null, theme, languages, edited, tokenizers, config };
}

/** Free the tokenizers no block of `state` holds: of blocks that went, or of states never shown. With `all`, every one. */
function release(state: HighlightState, all = false) {
  const keep = new Set<Block>();
  if (!all)
    for (const root of state.decorations.find(undefined, undefined, isRoot)) {
      const block = blockOf(root);
      if (block) keep.add(block);
    }
  state.tokenizers.release(keep);
}

/**
 * What loads once for every editor made from the extension: Pierre, again after a failed load, and
 * each language's painter, whose failure stands, its blocks staying plain until Pierre loads.
 */
export class Loader {
  private pierre: Promise<CodeHighlighter> | null = null;
  private painters = new Map<string, ReturnType<typeof painter>>();

  constructor(readonly options: CodeHighlightsOptions) {}

  loadPierre(): Promise<CodeHighlighter> {
    const { highlighter: highlights } = this.options;
    if (typeof highlights !== "function") return Promise.resolve(highlights);
    if (!this.pierre) {
      const started = highlights();
      this.pierre = started;
      started.catch(() => {
        // Started again by the next call; whoever awaits this one has the error.
        if (this.pierre === started) this.pierre = null;
      });
    }
    return this.pierre;
  }

  painter(language: string, load: NonNullable<CodeHighlightsOptions["loadLanguage"]>): ReturnType<typeof painter> {
    let made = this.painters.get(language);
    if (!made) this.painters.set(language, (made = painter(language, load, this.options.theme)));
    return made;
  }
}

/**
 * Loads what one editor highlights with. With `loadLanguage`, it paints each language's blocks as
 * its tokens arrive, then loads Pierre while the browser is idle (an editable editor only), as soon
 * as the cursor is in code, or at the latest on the first edit to code. Once typing pauses, it frees
 * the tokenizers of blocks that went.
 */
class HighlightsView implements PluginView {
  /** Languages this editor asked to paint. */
  private asked = new Set<string>();
  private idle = false;
  private waiting = false;
  /** Set once the editor lets this view go, which may be with the editor still running (its plugins reconfigured). */
  private destroyed = false;
  private cancelPreload: (() => void) | null = null;
  private sweep: ReturnType<typeof setTimeout> | null = null;
  /** The state this view last drew, whose tokenizers it frees when it goes. */
  private drawn: HighlightState | undefined;

  constructor(
    private readonly view: EditorView,
    private readonly loader: Loader,
  ) {
    this.drawn = this.current;
    // Made for a reconfigure that brought other options: the next transaction draws with them, so
    // one goes now, once ProseMirror has finished taking the new plugins.
    if (this.drawn && this.drawn.config !== loader.options)
      queueMicrotask(() => !this.destroyed && !this.view.isDestroyed && this.view.dispatch(skipHistory(this.view.state.tr)));
    this.paintLanguages();
    this.load();
  }

  private get current(): HighlightState | undefined {
    return key.getState(this.view.state);
  }

  update(view: EditorView, prev: EditorState) {
    this.drawn = this.current;
    this.paintLanguages();
    this.load();
    if (view.state.doc === prev.doc || !this.current?.tokenizers.size) return;
    if (this.sweep) clearTimeout(this.sweep);
    this.sweep = setTimeout(() => {
      this.sweep = null;
      const now = this.current;
      if (!this.view.isDestroyed && now) release(now);
    }, 1000);
  }

  /**
   * Free this view's tokenizers, those of the state it last drew, not the live state's: prosemirror-view
   * sets a new state before it destroys the plugin views. A new plugin view made for the same
   * tokenizers (the plugins reconfigured, this plugin's state kept) goes on with them, so those are
   * freed only once that turns out not to be so: the editor destroyed, or its state another's.
   */
  destroy() {
    this.destroyed = true;
    this.cancelPreload?.();
    if (this.sweep) clearTimeout(this.sweep);
    const { drawn, view } = this;
    if (!drawn) return;
    const unused = () => view.isDestroyed || key.getState(view.state)?.tokenizers !== drawn.tokenizers;
    if (unused()) release(drawn, true);
    else queueMicrotask(() => unused() && release(drawn, true));
  }

  /** Ask for the tokens of each language not asked for yet, and paint its blocks when they come. */
  private paintLanguages() {
    const { loadLanguage } = this.loader.options;
    const state = this.current;
    if (!state || state.pierre || !loadLanguage) return;
    const painting: Promise<unknown>[] = [];
    for (const language of state.languages) {
      if (this.asked.has(language)) continue;
      this.asked.add(language);
      const painted = this.loader.painter(language, loadLanguage).then(
        ({ tokens, options }) => this.dispatch(paintEffect.of({ language, tokens, options })),
        // No lexer by that name, or offline: the block stays plain until Pierre loads.
        () => {},
      );
      painting.push(painted);
    }
    if (painting.length) Promise.all(painting).then(() => !this.destroyed && this.schedulePreload());
  }

  /** Once the first paint is done, load Pierre while nothing else is happening. */
  private schedulePreload() {
    const state = this.current;
    if (this.cancelPreload || !state || state.pierre || !mode.isEditable(this.view.state) || !state.languages.size) return;
    const run = () => {
      this.idle = true;
      this.load();
    };
    const win = this.view.dom.ownerDocument.defaultView;
    if (win && typeof win.requestIdleCallback === "function") {
      const id = win.requestIdleCallback(run, { timeout: 2000 });
      this.cancelPreload = () => win.cancelIdleCallback(id);
    } else {
      const id = setTimeout(run, 200);
      this.cancelPreload = () => clearTimeout(id);
    }
  }

  /** Load Pierre when it is wanted: for any language without `loadLanguage`; with it, as the class says. */
  private load() {
    const { highlighter: highlights, loadLanguage } = this.loader.options;
    const state = this.current;
    if (!state || state.pierre || this.waiting || typeof highlights !== "function") return;
    const cursorInCode = this.view.hasFocus() && isInCode(this.view.state.selection.$from);
    if (loadLanguage ? !(state.edited || this.idle || cursorInCode) : !state.languages.size) return;
    this.waiting = true;
    this.loader.loadPierre().then(
      (pierre) => {
        this.waiting = false;
        this.dispatch(loadedEffect.of(pierre));
      },
      () => {
        // Tried again on the next change.
        this.waiting = false;
      },
    );
  }

  /** Bring what loaded into the state, unless Pierre beat it there. */
  private dispatch(effect: StateEffect<unknown>) {
    if (!this.destroyed && !this.current?.pierre) this.view.dispatch(StateEffect.add(this.view.state.tr, effect));
  }
}

/**
 * An editor's plugin, loading through `loader`, which every editor made from the extension shares.
 * The editor's tokenizers and theme are in its state, its timers in its plugin view.
 */
export function codeHighlightsPlugin(loader: Loader): Plugin<HighlightState> {
  const { options } = loader;
  return new Plugin<HighlightState>({
    key,
    state: {
      init: (_, state) => init(state.doc, options),
      apply: (tr, value) => apply(tr, value, options),
    },
    props: {
      decorations: (state) => key.getState(state)?.decorations,
    },
    view: (view) => new HighlightsView(view, loader),
  });
}
