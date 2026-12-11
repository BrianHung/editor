import { addEffects, defineEffect, effectOf } from "@editor-components/core";
import { type Command, type EditorState, Plugin, PluginKey, TextSelection, type Transaction } from "prosemirror-state";
import { getMatchHighlights, getSearchState, replaceAll, replaceNext, SearchQuery, setSearchState } from "prosemirror-search";
import type { DecorationSet } from "prosemirror-view";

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

/** Where find is: what `findOf` returns. */
export interface FindState {
  /** The find bar is open. Matches are marked only while it is. */
  open: boolean;
  /** What is being looked for. Kept when find closes, for the next time it opens. */
  query: string;
  options: FindOptions;
  /** Every match, in document order. Empty while closed. */
  matches: readonly FindMatch[];
  /** The index in `matches` of the match that is selected, or -1 when the selection isn't one. */
  current: number;
  /** Why the query doesn't compile, when it is a regular expression that doesn't. */
  error: string | null;
}

interface PluginState {
  open: boolean;
  query: string;
  options: FindOptions;
  error: string | null;
}

const key = new PluginKey<PluginState>("find");
const setFind = defineEffect<PluginState>();

const initial: PluginState = { open: false, query: "", options: { caseSensitive: false, wholeWord: false, regex: false }, error: null };

/** What prosemirror-search looks for while find is closed: nothing. */
const nothing = new SearchQuery({ search: "" });

/** Why `source` isn't a regular expression, or null when it is one. */
function regexError(source: string): string | null {
  try {
    new RegExp(source, "u");
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

/**
 * Change find as given and update prosemirror-search's query to match. While find is open, the
 * first match at or after the selection is selected, or else the first of all (one the selection
 * starts inside of included), so it becomes the current one.
 */
function update(
  state: EditorState,
  prev: PluginState,
  change: Partial<Omit<PluginState, "options" | "error">> & { options?: Partial<FindOptions> },
): Transaction {
  const options = { ...prev.options, ...change.options };
  const next: PluginState = { ...prev, ...change, options, error: null };
  if (next.open && options.regex && next.query) next.error = regexError(next.query);
  const tr = addEffects(state.tr, setFind.of(next)).setMeta("addToHistory", false);
  if (!next.open) return setSearchState(tr, nothing);
  const query = new SearchQuery({
    search: next.query,
    caseSensitive: options.caseSensitive,
    wholeWord: options.wholeWord,
    regexp: options.regex,
    literal: true,
  });
  const { from } = state.selection;
  const match = query.findNext(state, from) ?? query.findNext(state, 0);
  if (match) tr.setSelection(TextSelection.create(tr.doc, match.from, match.to)).scrollIntoView();
  return setSearchState(tr, query);
}

/**
 * Scroll an element into the middle of what scrolls it, unless all of it is already in view there:
 * inside the window, and inside its scroller less that scroller's scroll padding, where a find bar
 * over the text keeps its space.
 */
function reveal(element: Element | null) {
  if (!element) return;
  const box = element.getBoundingClientRect();
  const doc = element.ownerDocument.documentElement;
  let scroller = element.parentElement;
  while (scroller && !/auto|scroll/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
  const port = (scroller ?? doc).getBoundingClientRect();
  const padding = getComputedStyle(scroller ?? doc);
  const top = Math.max(scroller ? port.top : 0, 0) + (Number.parseFloat(padding.scrollPaddingTop) || 0);
  const bottom = Math.min(scroller ? port.bottom : doc.clientHeight, doc.clientHeight) - (Number.parseFloat(padding.scrollPaddingBottom) || 0);
  if (box.top >= top && box.bottom <= bottom && box.left >= 0 && box.right <= doc.clientWidth) return;
  element.scrollIntoView?.({ block: "center", inline: "nearest" });
}

/**
 * Whether find is open, and its query and options. The matching, the marks and the replacing are
 * prosemirror-search's `search()` plugin, which `defineFind` adds next to it. A selected match is
 * brought into view below a find bar over the text, which keeps its height as its scroller's scroll
 * padding: while the bar has focus, ProseMirror doesn't scroll to the selection, so this does, and
 * while the text has it (⌘G), this scrolls in ProseMirror's place, which knows no scroll padding.
 */
export function findPlugin(): Plugin<PluginState> {
  return new Plugin<PluginState>({
    key,
    state: { init: () => initial, apply: (tr, prev) => effectOf(tr, setFind) ?? prev },
    view: () => ({
      update(view, prevState) {
        if (!key.getState(view.state)?.open || view.hasFocus() || view.state.selection.eq(prevState.selection)) return;
        reveal(view.dom.querySelector(".ProseMirror-active-search-match"));
      },
    }),
    props: {
      handleScrollToSelection(view) {
        const match = key.getState(view.state)?.open ? view.dom.querySelector(".ProseMirror-active-search-match") : null;
        if (!match) return false;
        reveal(match);
        return true;
      },
    },
  });
}

const matchCache = new WeakMap<DecorationSet, readonly FindMatch[]>();

/** The matches prosemirror-search has marked, in document order. */
function matchesOf(state: EditorState): readonly FindMatch[] {
  const highlights = getMatchHighlights(state);
  let matches = matchCache.get(highlights);
  if (!matches) {
    matches = highlights
      .find()
      .map(({ from, to }) => ({ from, to }))
      .sort((a, b) => a.from - b.from);
    matchCache.set(highlights, matches);
  }
  return matches;
}

/** Where find is in `state`: the query, its options, the matches and which is selected. */
export function findOf(state: EditorState): FindState {
  const { open, query, options, error } = key.getState(state) ?? initial;
  const matches = matchesOf(state);
  const { from, to } = state.selection;
  return { open, query, options, matches, current: matches.findIndex((m) => m.from === from && m.to === to), error };
}

/** The selected text, when it is short and on one line: what ⌘F starts looking for. */
function selectedQuery(state: EditorState): string | undefined {
  const { from, to, empty, $from, $to } = state.selection;
  if (empty || !$from.sameParent($to) || to - from > 200) return undefined;
  return state.doc.textBetween(from, to) || undefined;
}

/**
 * Open find (⌘F), looking for the selected text, or else the last query, and select the first match
 * from the selection on. A find bar's field takes focus when find opens.
 */
export const openFind: Command = (state, dispatch) => {
  const find = key.getState(state);
  if (!find) return false;
  dispatch?.(update(state, find, { open: true, query: selectedQuery(state) ?? find.query }));
  return true;
};

/** Open find looking for `query`, as `openFind` does the selected text. */
export const openFindWith =
  (query: string): Command =>
  (state, dispatch) => {
    const find = key.getState(state);
    if (!find) return false;
    dispatch?.(update(state, find, { open: true, query }));
    return true;
  };

/** Look for `query`, with `options` changed as given, and select the first match from the selection on. */
export const setFindQuery =
  (query: string, options?: Partial<FindOptions>): Command =>
  (state, dispatch) => {
    const find = key.getState(state);
    if (!find) return false;
    dispatch?.(update(state, find, { query, options }));
    return true;
  };

/**
 * Run one of prosemirror-search's replace commands with `replace` as the query's replacement. The
 * replacement belongs to the find bar rather than the document, so it is given to the command in a
 * copy of the state; the transaction it makes applies to the document all the same.
 */
const withReplacement =
  (command: Command, replace: string): Command =>
  (state, dispatch, view) => {
    const search = getSearchState(state);
    if (!search?.query.valid) return false;
    const { query, range } = search;
    const { search: text, caseSensitive, wholeWord, regexp, literal } = query;
    const replacing = new SearchQuery({ search: text, caseSensitive, wholeWord, regexp, literal, replace });
    return command(state.apply(setSearchState(state.tr, replacing, range)), dispatch, view);
  };

/**
 * Replace the selected match with `replacement`, then select the next; with no match selected,
 * select the next one. In a regular expression, `$&` and `$1` stand for the match and its groups.
 */
export const replaceMatch = (replacement: string): Command => withReplacement(replaceNext, replacement);

/** Replace every match with `replacement`, as one change that a single undo takes back. */
export const replaceAllMatches = (replacement: string): Command => withReplacement(replaceAll, replacement);

/** Close find (Escape), leaving the current match selected. The query is kept for next time. */
export const closeFind: Command = (state, dispatch) => {
  const find = key.getState(state);
  if (!find?.open) return false;
  dispatch?.(update(state, find, { open: false }));
  return true;
};
