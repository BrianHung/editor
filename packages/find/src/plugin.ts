import { addEffects, defineEffect, effectOf } from "@editor-components/core";
import type { Node } from "prosemirror-model";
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
  /** Goes up each time the current match should scroll into view. */
  reveal: number;
  /** The matches marked: mapped through an edit, with only the textblocks it changed marked again. */
  decorations: DecorationSet;
}

/** A change to the find bar: any of its fields. */
interface FindUpdate {
  open?: boolean;
  query?: string;
  options?: Partial<FindOptions>;
  /** Make this index current, wrapping around. */
  current?: number;
  /** Make the first match at or after this position current. */
  anchor?: number;
  reveal?: boolean;
}

const key = new PluginKey<PluginState>("find");
const updateFind = defineEffect<FindUpdate>();
const NONE: readonly FindMatch[] = [];

const initial: PluginState = {
  open: false,
  query: "",
  options: defaultFindOptions,
  matches: NONE,
  current: -1,
  error: null,
  pattern: null,
  reveal: 0,
  decorations: DecorationSet.empty,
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
 * the changed textblocks (`blocks`, as content ranges) are searched again.
 */
function updateMatches(prev: readonly FindMatch[], tr: Transaction, pattern: RegExp): { matches: readonly FindMatch[]; blocks: [number, number][] } {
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
  if (!blocks.length) return { matches: kept, blocks };
  const seen = new Set<number>();
  for (const [start] of blocks) {
    if (seen.has(start)) continue;
    seen.add(start);
    kept.push(...matchRange(doc, pattern, start, start));
  }
  return { matches: kept.sort((a, b) => a.from - b.from), blocks };
}

const MATCH = { "data-find-match": "" };
const CURRENT = { "data-find-match": "", "data-find-current": "" };
const mark = (match: FindMatch, current: boolean) => Decoration.inline(match.from, match.to, current ? CURRENT : MATCH, { current });

/** Every match marked, the current one as current. */
const markAll = (doc: Node, matches: readonly FindMatch[], current: number) =>
  DecorationSet.create(
    doc,
    matches.map((m, i) => mark(m, i === current)),
  );

/** The marks after an edit: mapped, with the textblocks it changed marked again. */
function remark(set: DecorationSet, tr: Transaction, matches: readonly FindMatch[], blocks: readonly [number, number][]): DecorationSet {
  set = set.map(tr.mapping, tr.doc);
  const stale: Decoration[] = [];
  const add: Decoration[] = [];
  for (const [start, end] of blocks) {
    stale.push(...set.find(start, end));
    for (let i = indexFrom(matches, start); i >= 0 && i < matches.length; i++) {
      const match = matches[i];
      // indexFrom wraps to the first match past the last: that one isn't in this block.
      if (!match || match.from > end || match.from < start) break;
      add.push(mark(match, false));
    }
  }
  return set.remove(stale).add(tr.doc, add);
}

/** The marks with `current` as the current match; the one marked current before is at `before`, if anywhere. */
function markCurrent(set: DecorationSet, doc: Node, matches: readonly FindMatch[], current: number, before: FindMatch | null): DecorationSet {
  const was = before ? set.find(before.from, before.to, (spec) => spec.current) : [];
  const now = matches[current];
  if (was.length === (now ? 1 : 0) && (!now || (was[0]!.from === now.from && was[0]!.to === now.to))) return set;
  const replaced = now ? set.find(now.from, now.to).filter((d) => d.from === now.from && d.to === now.to) : [];
  const restored = was.map((d) => mark(d, false));
  return set.remove([...was, ...replaced]).add(doc, [...restored, ...(now ? [mark(now, true)] : [])]);
}

function apply(tr: Transaction, prev: PluginState): PluginState {
  const meta = effectOf(tr, updateFind);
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
  let marked: DecorationSet | null = null;
  let fresh = false;
  if (!next.open || !next.pattern) {
    next.matches = NONE;
  } else if (changed || !prev.open) {
    fresh = true;
    next.matches = matchRange(tr.doc, next.pattern);
    anchor ??= tr.selection.from;
  } else if (tr.docChanged) {
    const { matches, blocks } = updateMatches(prev.matches, tr, next.pattern);
    next.matches = matches;
    marked = remark(prev.decorations, tr, matches, blocks);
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
  if (!next.matches.length) next.decorations = DecorationSet.empty;
  else if (fresh) next.decorations = markAll(tr.doc, next.matches, next.current);
  else if (next.matches !== prev.matches || next.current !== prev.current) {
    const was = prev.matches[prev.current];
    const before = was ? { from: tr.mapping.map(was.from, -1), to: tr.mapping.map(was.to, 1) } : null;
    next.decorations = markCurrent(marked ?? prev.decorations, tr.doc, next.matches, next.current, before);
  }
  return next;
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
    props: { decorations: (state) => key.getState(state)?.decorations ?? null },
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

const update = (state: EditorState, change: FindUpdate) => addEffects(state.tr, updateFind.of(change)).setMeta("addToHistory", false);

/** The selected text, when it is short and on one line: what ⌘F starts looking for. */
function selectedQuery(state: EditorState): string | undefined {
  const { from, to, empty, $from, $to } = state.selection;
  if (empty || !$from.sameParent($to) || to - from > 200) return undefined;
  return state.doc.textBetween(from, to) || undefined;
}

/**
 * Open find (⌘F), looking for `query`, or else the selected text, or else the last query, and
 * scroll the current match into view. A find bar's field takes focus when find opens.
 */
export const openFind =
  (query?: string): Command =>
  (state, dispatch) => {
    if (!key.getState(state)) return false;
    dispatch?.(update(state, { open: true, reveal: true, query: query ?? selectedQuery(state) }));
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
      dispatch(addEffects(tr, updateFind.of({ anchor: match.from + text.length, reveal: true })));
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
