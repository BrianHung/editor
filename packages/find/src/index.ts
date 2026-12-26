import {
  type ChangeListener,
  type ChangeSource,
  Command,
  type Extension,
  changeListener,
  isChangeCanceled,
  markSource,
  plugin,
  Prec,
  StateEffect,
  mode,
  requestMeasure,
  transactionListener,
  skipHistory,
  scrollerOf,
  decorationAttributes,
  decorationAttributesOf,
  ViewPlugin,
} from "@editor-components/core";
import { findNext, findPrev, search, getMatchHighlights, getSearchState, replaceAll, replaceNext, SearchQuery, setSearchState } from "prosemirror-search";
import { isRemoteTransaction } from "@editor-components/core/binding";
import { type EditorState, Plugin, PluginKey, type Selection, TextSelection, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";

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

const key = new PluginKey<PluginState>("find");
const setFind = StateEffect.define<PluginState>({ name: "setFind" });

const initial: PluginState = {
  open: false,
  query: "",
  options: { caseSensitive: false, wholeWord: false, regexp: false },
  error: null,
  replacement: "",
};

/** What find's listeners hear, each value as it changes, with why, before it is kept. `details.cancel()` refuses it. */
export interface FindListeners {
  /** Find opened (⌘F, `"keyboard"`) or closed (Escape). */
  onOpenChange?: ChangeListener<boolean> | undefined;
  /** What is looked for changed: typed in a find bar (`"input"`), or opened with the selected text. */
  onQueryChange?: ChangeListener<string> | undefined;
}

/** The change listeners for `listeners`, as `find({ onOpenChange, … })` gives them. */
const findListener = ({ onOpenChange, onQueryChange }: FindListeners): Extension => [
  changeListener(key, (value) => value.open, onOpenChange),
  changeListener(key, (value) => value.query, onQueryChange),
];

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
 * scroller's scroll padding, or under `cover`, a find bar over the text. A layout read.
 */
function outOfView(element: Element, cover: Element | null): boolean {
  const box = element.getBoundingClientRect();
  const doc = element.ownerDocument.documentElement;
  const scroller = scrollerOf(element);
  const port = (scroller ?? doc).getBoundingClientRect();
  const padding = element.ownerDocument.defaultView?.getComputedStyle(scroller ?? doc);
  if (!padding) return false;
  const padded = Math.max(scroller ? port.top : 0, 0) + (Number.parseFloat(padding.scrollPaddingTop) || 0);
  const top = cover ? Math.max(padded, cover.getBoundingClientRect().bottom + COVER_GAP) : padded;
  const bottom = Math.min(scroller ? port.bottom : doc.clientHeight, doc.clientHeight) - (Number.parseFloat(padding.scrollPaddingBottom) || 0);
  return box.top < top || box.bottom > bottom || box.left < 0 || box.right > doc.clientWidth;
}

/** The room kept between a find bar over the text and the match brought into view under it, in pixels. */
const COVER_GAP = 16;

/** What covers the text while find is open, by editor: a find bar over it (`find.cover`). */
class Cover {
  element: Element | null = null;
  destroy() {}
}
const covers = ViewPlugin.define(() => new Cover(), { name: "findCover" });

/** The selected match as drawn, by its `data-search-match`. */
const selectedMatch = (view: EditorView) => view.dom.querySelector("[data-search-match=active]");

/** In the view's next measure, scroll the selected match into the middle of what scrolls it, unless it is in view there already. */
const reveal = (view: EditorView) =>
  requestMeasure(view, {
    key: reveal,
    read: (view) => {
      const match = selectedMatch(view);
      return match && outOfView(match, covers.get(view)?.element ?? null) ? match : null;
    },
    write: (match) => match?.scrollIntoView?.({ block: "center", inline: "nearest" }),
  });

/**
 * Whether find is open, and its query and options. The matching and the replacing are
 * prosemirror-search's `search()` plugin, which `find` adds next to it; the matches are drawn here.
 * A selected match is brought into view below a find bar over the text (`find.cover`): while the
 * bar has focus, ProseMirror doesn't scroll to the selection, so this does, and while the text has it
 * (⌘G), this scrolls in ProseMirror's place, which knows nothing of the bar.
 */
function findPlugin(): Plugin<PluginState> {
  return new Plugin<PluginState>({
    key,
    state: {
      init: () => initial,
      apply: (tr, prev, before, after) => {
        const next = StateEffect.valuesOf(tr, setFind).at(-1);
        return next && !isChangeCanceled(tr, key, { value: prev, next, before, after }) ? next : prev;
      },
    },
    props: {
      decorations: drawnMatches,
      handleScrollToSelection(view) {
        if (!key.getState(view.state)?.open || !selectedMatch(view)) return false;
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

/**
 * prosemirror-search's plugin without its drawing, which gives the matches classes of its own: find
 * draws them instead (`drawnMatches`), by name, for `decorationAttributes` to style.
 */
function searching(): Plugin {
  const { spec } = search();
  const { decorations: _drawn, ...props } = spec.props ?? {};
  return new Plugin({ ...spec, props });
}

const drawnCache = new WeakMap<DecorationSet, { selection: Selection; attrs: object; set: DecorationSet }>();

/**
 * The matches as find draws them: each a `search-match` decoration, `data-search-match`, and the
 * selected one `search-match-active`, `data-search-match="active"`. Made again only when the matches,
 * the selection or the attributes change.
 */
function drawnMatches(state: EditorState): DecorationSet {
  const highlights = getMatchHighlights(state);
  const attrs = decorationAttributes.get(state);
  const last = drawnCache.get(highlights);
  if (last?.selection.eq(state.selection) && last.attrs === attrs) return last.set;
  const match = decorationAttributesOf(state, "search-match", { "data-search-match": "" });
  const active = decorationAttributesOf(state, "search-match-active", { "data-search-match": "active" });
  const { from, to } = state.selection;
  const set = DecorationSet.create(
    state.doc,
    matchesOf(state).map((m) => Decoration.inline(m.from, m.to, m.from === from && m.to === to ? active : match)),
  );
  drawnCache.set(highlights, { selection: state.selection, attrs, set });
  return set;
}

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

/** Look for `query`, with `options` changed as given, and select the first match from the selection on. */
const setFindQuery =
  (query: string, options?: Partial<FindQuery>): Command =>
  (state, dispatch) => {
    const find = key.getState(state);
    if (!find) return false;
    dispatch?.(update(state, find, { query, options }));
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
 * Find and replace, on prosemirror-search: whether find is open, the matches drawn in the text (the
 * decorations `search-match`, `data-search-match`, and `search-match-active`, `data-search-match="active"`
 * on the selected one, which `decorationAttributes` style), and
 * its keys: ⌘F opens find, ⌘G and ⇧⌘G select the next and previous match, and Escape closes it.
 * Each is a named command: `find.open.keys(["Mod-Shift-f"])` moves one. `listeners` hear find
 * open, close and change its query, with why, and can cancel it.
 */
export function find(listeners: FindListeners = {}): Extension {
  return [
    plugin.compute([], () => [findPlugin(), searching()]),
    covers,
    findListener(listeners),
    revealSelectedMatch,
    openFind.keyBinding,
    findNextMatch.keyBinding,
    findPrevMatch.keyBinding,
    closeFind.keyBinding,
  ];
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

/** Listeners for find's changes, as `find({ onOpenChange, … })` gives them, for a part to add while it is mounted. */
find.listener = findListener;

/** Close find (Escape), leaving the current match selected. The query is kept for next time. */
find.close = closeFind;

/**
 * Keep the matches of `view` brought into view below `element`, a find bar over the text, until the
 * returned function is called; `Find.Root` does this for its own element. It brings the selected
 * match out from under the bar now.
 */
find.cover = (view: EditorView, element: Element): (() => void) => {
  const at = covers.get(view);
  if (at) at.element = element;
  reveal(view);
  return () => {
    if (at?.element === element) at.element = null;
  };
};

/**
 * Replace the selected match with find's replacement (`find.setReplacement`), then select the next;
 * with no match selected, select the next one. prosemirror-search's `replaceNext`.
 */
find.replace = replaceMatch;

/** Replace every match with find's replacement, as one change that a single undo takes back. prosemirror-search's `replaceAll`. */
find.replaceAll = replaceAllMatches;

/**
 * Look for `query`, with `options` changed as given, and select the first match from the selection
 * on. Mark the transaction with why (`markSource`) for the listeners.
 */
find.setQuery = setFindQuery;

/**
 * Replace matches with `replacement` from here on: it is the query's replacement, which
 * prosemirror-search's replace commands read. The selection stays where it is.
 */
find.setReplacement = setFindReplacement;
