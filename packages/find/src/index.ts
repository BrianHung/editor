import {
  type ChangeListener,
  type ChangeSource,
  Command,
  Facet,
  markSource,
  plugin,
  Prec,
  union,
  StateEffect,
  mode,
  requestMeasure,
  sourceOf,
  tellChange,
  transactionListener,
  skipHistory,
  scrollerOf,
} from "@editor-components/core";
import { findNext, findPrev, search, getMatchHighlights, getSearchState, replaceAll, replaceNext, SearchQuery, setSearchState } from "prosemirror-search";
import { isRemoteTransaction } from "@editor-components/core/binding";
import { type EditorState, Plugin, PluginKey, TextSelection, type Transaction } from "prosemirror-state";
import type { DecorationSet, EditorView } from "prosemirror-view";

/** How a query is matched. */
export interface FindQuery {
  /** Letters must match in case. Off by default. */
  caseSensitive: boolean;
  /** A match can't start or end inside a word. Off by default. */
  wholeWord: boolean;
  /** The query is a JavaScript regular expression. Off by default. */
  regexp: boolean;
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
  /** Case, whole words and regular expressions, each on or off. */
  options: FindQuery;
  /** Every match, in document order. Empty while closed. */
  matches: readonly FindMatch[];
  /** The index in `matches` of the match that is selected, or -1 when the selection isn't one. */
  current: number;
  /** Why the query doesn't compile, when it is a regular expression that doesn't. */
  error: string | null;
  /** What a match is replaced with. In a regular expression, `$&` and `$1` stand for the match and its groups. */
  replacement: string;
}

interface PluginState {
  open: boolean;
  query: string;
  options: FindQuery;
  error: string | null;
  replacement: string;
}

/** Find with what last changed it, for its listeners. */
interface Kept extends PluginState {
  source: ChangeSource;
}

const key = new PluginKey<Kept>("find");
const setFind = StateEffect.define<PluginState>({ name: "setFind" });

const initial: Kept = {
  open: false,
  query: "",
  options: { caseSensitive: false, wholeWord: false, regexp: false },
  error: null,
  replacement: "",
  source: { reason: "imperative" },
};

/** What find's listeners hear, each value as it changes, with why. `details.cancel()` keeps it as it was. */
export interface FindListeners {
  /** Find opened (⌘F, `"keyboard"`) or closed (Escape). */
  onOpenChange?: ChangeListener<boolean> | undefined;
  /** What is looked for changed: typed in a find bar (`"input"`), or opened with the selected text. */
  onQueryChange?: ChangeListener<string> | undefined;
}

/** The listeners `find({ onOpenChange, … })` gives: every one is told. */
const findListener = Facet.define<FindListeners>({ name: "findListener" });

/** What a canceled change's undoing is marked with, so the listeners don't hear it as one of its own. */
const canceled: ChangeSource = { reason: "cancel" };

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
  change: Partial<Omit<PluginState, "options" | "error">> & { options?: Partial<FindQuery> | undefined },
): Transaction {
  const options = { ...prev.options, ...change.options };
  const next: PluginState = { ...prev, ...change, options, error: null };
  if (next.open && options.regexp && next.query) next.error = regexError(next.query);
  const tr = skipHistory(StateEffect.add(state.tr, setFind.of(next)));
  if (!next.open) return setSearchState(tr, nothing);
  const query = searchQuery(next);
  const { from } = state.selection;
  const match = query.findNext(state, from) ?? query.findNext(state, 0);
  if (match) tr.setSelection(TextSelection.create(tr.doc, match.from, match.to)).scrollIntoView();
  return setSearchState(tr, query);
}

/**
 * Text a suggestion deletes, under review's `deletion` mark, isn't matched: replacing a match in the
 * suggest mode strikes it out and leaves it there.
 */
const notDeleted = (state: EditorState, { from, to }: FindMatch) => {
  const deletion = state.schema.marks.deletion;
  return !deletion || !state.doc.rangeHasMark(from, to, deletion);
};

/** prosemirror-search's query for find as it is. */
const searchQuery = ({ query, options, replacement }: PluginState) =>
  new SearchQuery({
    search: query,
    caseSensitive: options.caseSensitive,
    wholeWord: options.wholeWord,
    regexp: options.regexp,
    literal: true,
    replace: replacement,
    filter: notDeleted,
  });

/**
 * Whether `element` is out of view: outside the window, or outside its scroller less that
 * scroller's scroll padding, where a find bar over the text keeps its space. A layout read.
 */
function outOfView(element: Element): boolean {
  const box = element.getBoundingClientRect();
  const doc = element.ownerDocument.documentElement;
  const scroller = scrollerOf(element);
  const port = (scroller ?? doc).getBoundingClientRect();
  const padding = element.ownerDocument.defaultView?.getComputedStyle(scroller ?? doc);
  if (!padding) return false;
  const top = Math.max(scroller ? port.top : 0, 0) + (Number.parseFloat(padding.scrollPaddingTop) || 0);
  const bottom = Math.min(scroller ? port.bottom : doc.clientHeight, doc.clientHeight) - (Number.parseFloat(padding.scrollPaddingBottom) || 0);
  return box.top < top || box.bottom > bottom || box.left < 0 || box.right > doc.clientWidth;
}

/** In the view's next measure, scroll the selected match into the middle of what scrolls it, unless it is in view there already. */
const reveal = (view: EditorView) =>
  requestMeasure(view, {
    key: reveal,
    read: (view) => {
      const match = view.dom.querySelector(".ProseMirror-active-search-match");
      return match && outOfView(match) ? match : null;
    },
    write: (match) => match?.scrollIntoView?.({ block: "center", inline: "nearest" }),
  });

/**
 * Whether find is open, and its query and options. The matching, the marks and the replacing are
 * prosemirror-search's `search()` plugin, which `find` adds next to it. A selected match is
 * brought into view below a find bar over the text, which keeps its height as its scroller's scroll
 * padding: while the bar has focus, ProseMirror doesn't scroll to the selection, so this does, and
 * while the text has it (⌘G), this scrolls in ProseMirror's place, which knows no scroll padding.
 */
function findPlugin(): Plugin<Kept> {
  return new Plugin<Kept>({
    key,
    state: {
      init: () => initial,
      apply: (tr, prev, before) => {
        const next = StateEffect.valuesOf(tr, setFind).at(-1);
        return next ? { ...next, source: sourceOf(tr, before) } : prev;
      },
    },
    view: () => ({
      update(view, before) {
        const listeners = findListener.get(view.state);
        const was = key.getState(before);
        const now = key.getState(view.state);
        if (!listeners.length || !was || !now || was === now || now.source.reason === canceled.reason) return;
        let cancel =
          was.open !== now.open &&
          tellChange(
            listeners.map((each) => each.onOpenChange),
            now.open,
            now.source,
          );
        if (was.query !== now.query)
          cancel =
            tellChange(
              listeners.map((each) => each.onQueryChange),
              now.query,
              now.source,
            ) || cancel;
        if (cancel) view.dispatch(markSource(update(view.state, now, { open: was.open, query: was.query }), canceled));
      },
    }),
    props: {
      handleScrollToSelection(view) {
        if (!key.getState(view.state)?.open || !view.dom.querySelector(".ProseMirror-active-search-match")) return false;
        reveal(view);
        return true;
      },
    },
  });
}

/** While the find bar has focus, bring a match this editor selected into view. A peer's edit only maps the selection. */
const revealSelectedMatch = transactionListener.of(({ view, transactions, startState, state }) => {
  if (!key.getState(state)?.open || view.hasFocus() || state.selection.eq(startState.selection)) return;
  if (transactions.some((tr) => tr.selectionSet && !isRemoteTransaction(tr, startState))) reveal(view);
});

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
  const { open, query, options, error, replacement } = key.getState(state) ?? initial;
  const matches = matchesOf(state);
  const { from, to } = state.selection;
  return { open, query, options, matches, current: matches.findIndex((m) => m.from === from && m.to === to), error, replacement };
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
const openFind = Command.define({
  name: "openFind",
  keys: ["Mod-f"],
  prec: Prec.default,
  fallback: (state, dispatch) => {
    const find = key.getState(state);
    if (!find) return false;
    const selected = selectedQuery(state);
    // With regular expressions on, the text is still what to find: escaped.
    const query = selected && find.options.regexp ? selected.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : selected;
    dispatch?.(update(state, find, { open: true, query: query ?? find.query }));
    return true;
  },
});

/** `tr`, marked as made from `source` where there is one. */
const from = (tr: Transaction, source: ChangeSource | undefined) => (source ? markSource(tr, source) : tr);

/** Open find looking for `query`, as `openFind` does the selected text; `source` says why. */
const openFindWith =
  (query: string, source?: ChangeSource): Command =>
  (state, dispatch) => {
    const find = key.getState(state);
    if (!find) return false;
    dispatch?.(from(update(state, find, { open: true, query }), source));
    return true;
  };

/**
 * Look for `query`, with `options` changed as given, and select the first match from the selection
 * on; `source` says why (`{ reason: "input", event }` from a field).
 */
const setFindQuery =
  (query: string, options?: Partial<FindQuery>, source?: ChangeSource): Command =>
  (state, dispatch) => {
    const find = key.getState(state);
    if (!find) return false;
    dispatch?.(from(update(state, find, { query, options }), source));
    return true;
  };

/**
 * Replace matches with `replacement` from here on: it is the query's replacement, which
 * prosemirror-search's replace commands read. The selection stays where it is.
 */
const setFindReplacement =
  (replacement: string): Command =>
  (state, dispatch) => {
    const find = key.getState(state);
    if (!find) return false;
    if (dispatch) {
      const next = { ...find, replacement };
      const tr = skipHistory(StateEffect.add(state.tr, setFind.of(next)));
      const search = getSearchState(state);
      dispatch(find.open && search ? setSearchState(tr, searchQuery(next), search.range) : tr);
    }
    return true;
  };

/**
 * Replace the selected match with find's replacement (`setFindReplacement`), then select the next;
 * with no match selected, select the next one. prosemirror-search's `replaceNext`.
 */
const replaceMatch: Command = (state, dispatch, view) => !!key.getState(state)?.open && mode.isEditable(state) && replaceNext(state, dispatch, view);

/** Replace every match with find's replacement, as one change that a single undo takes back. prosemirror-search's `replaceAll`. */
const replaceAllMatches: Command = (state, dispatch, view) => !!key.getState(state)?.open && mode.isEditable(state) && replaceAll(state, dispatch, view);

/** Close find (Escape), leaving the current match selected. The query is kept for next time. */
const closeFind = Command.define({
  name: "closeFind",
  keys: ["Escape"],
  prec: Prec.default,
  fallback: (state, dispatch) => {
    const find = key.getState(state);
    if (!find?.open) return false;
    dispatch?.(update(state, find, { open: false }));
    return true;
  },
});

const findNextMatch = Command.define({ name: "findNext", keys: ["Mod-g"], prec: Prec.default, fallback: findNext });
const findPrevMatch = Command.define({ name: "findPrevious", keys: ["Shift-Mod-g"], prec: Prec.default, fallback: findPrev });

/**
 * Find and replace, on prosemirror-search: whether find is open, the matches marked in the text
 * (`.ProseMirror-search-match`, and `.ProseMirror-active-search-match` on the selected one), and
 * its keys: ⌘F opens find, ⌘G and ⇧⌘G select the next and previous match, and Escape closes it.
 * Each is a named command: `find.open.keys(["Mod-Shift-f"])` moves one. `listeners` hear find
 * open, close and change its query, with why, and can cancel it.
 */
export function find(listeners: FindListeners = {}) {
  return union(
    plugin.compute([], () => [findPlugin(), search()]),
    listeners.onOpenChange || listeners.onQueryChange ? findListener.of(listeners) : union(),
    revealSelectedMatch,
    openFind.keyBinding,
    findNextMatch.keyBinding,
    findPrevMatch.keyBinding,
    closeFind.keyBinding,
  );
}

/**
 * Open find (⌘F), looking for the selected text, or else the last query, and select the first match
 * from the selection on. A find bar's field takes focus when find opens.
 */
find.open = openFind;

/** Select the next match, wrapping from the last to the first (⌘G): prosemirror-search's `findNext`. */
find.next = findNextMatch;

/** Select the previous match, wrapping from the first to the last (⇧⌘G): prosemirror-search's `findPrev`. */
find.previous = findPrevMatch;

/** Open find looking for `query`, as `find.open` does the selected text; `source` says why. */
find.openWith = openFindWith;

/** Listeners every change to find is told of, as `find({ onOpenChange, … })` gives them. */
find.listener = findListener;

/** Close find (Escape), leaving the current match selected. The query is kept for next time. */
find.close = closeFind;

/**
 * Replace the selected match with find's replacement (`find.setReplacement`), then select the next;
 * with no match selected, select the next one. prosemirror-search's `replaceNext`.
 */
find.replace = replaceMatch;

/** Replace every match with find's replacement, as one change that a single undo takes back. prosemirror-search's `replaceAll`. */
find.replaceAll = replaceAllMatches;

/** Look for `query`, with `options` changed as given, and select the first match from the selection on; `source` says why. */
find.setQuery = setFindQuery;

/**
 * Replace matches with `replacement` from here on: it is the query's replacement, which
 * prosemirror-search's replace commands read. The selection stays where it is.
 */
find.setReplacement = setFindReplacement;
