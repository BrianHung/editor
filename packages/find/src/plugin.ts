import { type Command, type EditorState, Plugin, PluginKey, TextSelection, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { blockText, compileQuery, defaultFindOptions, expandReplacement, type FindMatch, type FindOptions, matchRange } from "./search";

/** Where find is: what `findState` returns. */
export interface FindState {
  /** The find bar is open. Matches are kept and marked only while it is. */
  open: boolean;
  /** What is being looked for. Kept when find closes, for the next time it opens. */
  query: string;
  options: FindOptions;
  /** Every match, in document order. Empty while closed. */
  matches: readonly FindMatch[];
  /** The index in `matches` of the current match, or -1 when there are none. */
  current: number;
  /** Why the query doesn't compile, when it is a regular expression that doesn't. */
  error: string | null;
}

interface PluginState extends FindState {
  pattern: RegExp | null;
  /** Goes up each time something asks for the find field. */
  focus: number;
  /** Goes up each time the current match should scroll into view. */
  reveal: number;
}

interface Meta {
  open?: boolean;
  query?: string;
  options?: Partial<FindOptions>;
  /** Make this index current, wrapping around. */
  current?: number;
  /** Make the first match at or after this position current. */
  anchor?: number;
  reveal?: boolean;
  focus?: boolean;
}

const key = new PluginKey<PluginState>("find");
const NONE: readonly FindMatch[] = [];

const initial: PluginState = {
  open: false,
  query: "",
  options: defaultFindOptions,
  matches: NONE,
  current: -1,
  error: null,
  pattern: null,
  focus: 0,
  reveal: 0,
};

const sameOptions = (a: FindOptions, b: FindOptions) => a.caseSensitive === b.caseSensitive && a.wholeWord === b.wholeWord && a.regex === b.regex;

/** The first match starting at or after `pos`, wrapping to the first; -1 when there are none. */
function indexFrom(matches: readonly FindMatch[], pos: number): number {
  if (!matches.length) return -1;
  let lo = 0;
  let hi = matches.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (matches[mid]!.from < pos) lo = mid + 1;
    else hi = mid;
  }
  return lo === matches.length ? 0 : lo;
}

/**
 * The matches after a change: those outside the changed textblocks are mapped through it, and only
 * the changed textblocks are searched again.
 */
function updateMatches(prev: readonly FindMatch[], tr: Transaction, pattern: RegExp): readonly FindMatch[] {
  const { doc, mapping } = tr;
  const blocks: [number, number][] = [];
  mapping.maps.forEach((map, i) => {
    const rest = mapping.slice(i + 1);
    map.forEach((_oldFrom, _oldTo, newFrom, newTo) => {
      const from = Math.max(0, rest.map(newFrom, -1));
      const to = Math.min(doc.content.size, Math.max(from, rest.map(newTo, 1)));
      doc.nodesBetween(from, to, (node, pos) => {
        if (!node.isTextblock) return true;
        blocks.push([pos + 1, pos + 1 + node.content.size]);
        return false;
      });
    });
  });
  const dirty = (from: number) => blocks.some(([start, end]) => from >= start && from <= end);
  const kept: FindMatch[] = [];
  for (const match of prev) {
    const from = mapping.map(match.from, 1);
    const to = mapping.map(match.to, -1);
    // Anything inside it changed, or it was deleted: its block is searched again, or it is gone.
    if (to - from !== match.to - match.from || dirty(from)) continue;
    kept.push({ from, to });
  }
  if (!blocks.length) return kept;
  const seen = new Set<number>();
  for (const [start] of blocks) {
    if (seen.has(start)) continue;
    seen.add(start);
    kept.push(...matchRange(doc, pattern, start, start));
  }
  return kept.sort((a, b) => a.from - b.from);
}

function apply(tr: Transaction, prev: PluginState): PluginState {
  const meta = tr.getMeta(key) as Meta | undefined;
  if (!meta && !tr.docChanged) return prev;
  const next: PluginState = { ...prev };
  if (meta?.open !== undefined) next.open = meta.open;
  const options = meta?.options ? { ...prev.options, ...meta.options } : prev.options;
  const query = meta?.query ?? prev.query;
  const changed = query !== prev.query || !sameOptions(options, prev.options);
  if (changed) {
    next.query = query;
    next.options = options;
    Object.assign(next, compileQuery(query, options));
  }
  let anchor = meta?.anchor;
  if (!next.open || !next.pattern) {
    next.matches = NONE;
  } else if (changed || !prev.open) {
    next.matches = matchRange(tr.doc, next.pattern);
    anchor ??= tr.selection.from;
  } else if (tr.docChanged) {
    next.matches = updateMatches(prev.matches, tr, next.pattern);
    // The current match stays current if it survived, or the next one after it does.
    const was = prev.matches[prev.current];
    if (was) anchor ??= tr.mapping.map(was.from, 1);
  }
  const count = next.matches.length;
  if (!count) next.current = -1;
  else if (meta?.current !== undefined) next.current = ((meta.current % count) + count) % count;
  else if (anchor !== undefined) next.current = indexFrom(next.matches, anchor);
  else next.current = Math.min(Math.max(prev.current, 0), count - 1);
  if (meta?.reveal) next.reveal++;
  if (meta?.focus) next.focus++;
  return next;
}

const decorationCache = new WeakMap<PluginState, DecorationSet>();

function decorations(state: EditorState): DecorationSet {
  const find = key.getState(state);
  if (!find?.matches.length) return DecorationSet.empty;
  let set = decorationCache.get(find);
  if (!set) {
    set = DecorationSet.create(
      state.doc,
      find.matches.map((m, i) =>
        Decoration.inline(m.from, m.to, i === find.current ? { "data-find-match": "", "data-find-current": "" } : { "data-find-match": "" }),
      ),
    );
    decorationCache.set(find, set);
  }
  return set;
}

/** Scroll an element into the middle of the window, unless all of it is already in view. */
function reveal(element: Element | null) {
  if (!element) return;
  const box = element.getBoundingClientRect();
  const doc = element.ownerDocument.documentElement;
  if (box.top >= 0 && box.left >= 0 && box.bottom <= doc.clientHeight && box.right <= doc.clientWidth) return;
  element.scrollIntoView?.({ block: "center", inline: "nearest" });
}

/** The find plugin: its state, the decorations that mark matches, and scrolling to the current one. */
export function findPlugin(): Plugin<PluginState> {
  return new Plugin<PluginState>({
    key,
    state: { init: () => initial, apply: (tr, prev) => apply(tr, prev) },
    props: { decorations },
    view: () => ({
      update(view, prevState) {
        const now = key.getState(view.state);
        if (now && now.reveal !== key.getState(prevState)?.reveal) reveal(view.dom.querySelector("[data-find-current]"));
      },
    }),
  });
}

/** Where find is in `state`: the query, its options, the matches and which is current. */
export function findState(state: EditorState): FindState {
  const { open, query, options, matches, current, error } = key.getState(state) ?? initial;
  return { open, query, options, matches, current, error };
}

/**
 * A number that goes up each time the find field is asked for (⌘F). A find field focuses itself,
 * with its text selected, when it changes.
 */
export function findFocusRequest(state: EditorState): number {
  return key.getState(state)?.focus ?? 0;
}

const update = (state: EditorState, meta: Meta) => state.tr.setMeta(key, meta).setMeta("addToHistory", false);

/** The selected text, when it is short and on one line: what ⌘F starts looking for. */
function selectedQuery(state: EditorState): string | undefined {
  const { from, to, empty, $from, $to } = state.selection;
  if (empty || !$from.sameParent($to) || to - from > 200) return undefined;
  return state.doc.textBetween(from, to) || undefined;
}

/**
 * Open find and ask for its field (⌘F), looking for `query`, or else the selected text, or else
 * the last query. Works while find is open too: it puts focus back in the field.
 */
export const openFind =
  (query?: string): Command =>
  (state, dispatch) => {
    if (!key.getState(state)) return false;
    dispatch?.(update(state, { open: true, focus: true, reveal: true, query: query ?? selectedQuery(state) }));
    return true;
  };

/**
 * Look for `query`, with `options` changed as given, and make the first match at or after the
 * selection current, scrolling it into view.
 */
export const setFindQuery =
  (query: string, options?: Partial<FindOptions>): Command =>
  (state, dispatch) => {
    if (!key.getState(state)) return false;
    dispatch?.(update(state, { query, options, reveal: true }));
    return true;
  };

const step =
  (by: 1 | -1): Command =>
  (state, dispatch) => {
    const find = key.getState(state);
    if (!find?.matches.length) return false;
    dispatch?.(update(state, { current: find.current + by, reveal: true }));
    return true;
  };

/** Make the next match current, wrapping from the last to the first, and scroll it into view (⌘G). */
export const findNext = (): Command => step(1);

/** Make the previous match current, wrapping from the first to the last (⇧⌘G). */
export const findPrevious = (): Command => step(-1);

/** The text that replaces a match: with `$1` and the like filled in when the query is a regular expression. */
function replacementFor(state: EditorState, find: PluginState, match: FindMatch, replacement: string): string {
  if (!find.options.regex || !find.pattern) return replacement;
  const $from = state.doc.resolve(match.from);
  const sticky = new RegExp(find.pattern.source, `${find.pattern.flags}y`);
  sticky.lastIndex = match.from - $from.start();
  return expandReplacement(replacement, sticky.exec(blockText($from.parent)));
}

/** Replace the current match with `replacement`, then make the next match current. */
export const replaceCurrent =
  (replacement: string): Command =>
  (state, dispatch) => {
    const find = key.getState(state);
    const match = find?.matches[find.current];
    if (!find || !match) return false;
    if (dispatch) {
      const text = replacementFor(state, find, match, replacement);
      const tr = state.tr.insertText(text, match.from, match.to);
      dispatch(tr.setMeta(key, { anchor: match.from + text.length, reveal: true } satisfies Meta));
    }
    return true;
  };

/** Replace every match with `replacement`, as one change that a single undo takes back. */
export const replaceAll =
  (replacement: string): Command =>
  (state, dispatch) => {
    const find = key.getState(state);
    if (!find?.matches.length) return false;
    if (dispatch) {
      const tr = state.tr;
      // From the last, so the positions of those before it still hold.
      for (let i = find.matches.length - 1; i >= 0; i--) {
        const match = find.matches[i]!;
        tr.insertText(replacementFor(state, find, match, replacement), match.from, match.to);
      }
      dispatch(tr);
    }
    return true;
  };

/** Options for `closeFind`. */
export interface CloseFindOptions {
  /** Select the current match, so the cursor is where find left off. On by default. */
  select?: boolean;
}

/** Close find (Escape). The query is kept for next time. */
export const closeFind =
  ({ select = true }: CloseFindOptions = {}): Command =>
  (state, dispatch) => {
    const find = key.getState(state);
    if (!find?.open) return false;
    if (dispatch) {
      const tr = update(state, { open: false });
      const match = find.matches[find.current];
      if (select && match) tr.setSelection(TextSelection.create(tr.doc, match.from, match.to)).scrollIntoView();
      dispatch(tr);
    }
    return true;
  };
