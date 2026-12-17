import { type Command, dispatchFilter, isEditable, plugins, redo, undo, union } from "@editor-components/core";
import { isRemoteTransaction } from "@editor-components/core/binding";
import { historyTransactions, imeCompositionOf, skipHistory, skipsHistory } from "@editor-components/core/internal";

import { type EditorState, Plugin, PluginKey, Selection, type Transaction } from "prosemirror-state";
import { AddMarkStep, type Mapping, RemoveMarkStep, ReplaceStep, type StepMap } from "prosemirror-transform";
import { Branch } from "./branch";

// The undo history: prosemirror-history's, owned here so that grouping edits into undo steps is the
// history's own business. A transaction says how it groups with `history.isolate` and `history.join`,
// metas only this module reads; an IME's text is one step per composition, as prosemirror-history groups it.

/** Which side of a transaction `history.isolate` closes the undo step on. */
export type HistoryIsolation = "before" | "after" | true;

/** The undo history in a state: the two branches, and what the last edit was, for grouping the next. */
class HistoryState {
  constructor(
    readonly done: Branch,
    readonly undone: Branch,
    /** Where the last edit changed the document, to group an edit next to it. */
    readonly prevRanges: readonly number[] | null,
    /** When the last edit was made; 0 when the next starts an undo step. */
    readonly prevTime: number,
    /** The IME composition the last edit typed, which the edits of one composition share. */
    readonly prevComposition: number,
    readonly selectionMoved: boolean,
    /** Whether the next edit not appended to this one starts an undo step (`history.isolate(tr, "after")`). */
    readonly isolateNext = false,
  ) {}

  /** This history with its current undo step closed: the next edit starts one. */
  isolated(): HistoryState {
    return new HistoryState(this.done, this.undone, null, 0, -1, this.selectionMoved);
  }

  /** This history with its current undo step closed once the edits appended to the last are in it. */
  isolatedAfter(): HistoryState {
    return new HistoryState(this.done, this.undone, this.prevRanges, this.prevTime, this.prevComposition, this.selectionMoved, true);
  }
}

interface HistoryConfig {
  depth: number;
  newGroupDelay: number;
}

const historyKey = new PluginKey<HistoryState>("history");
const isolateKey = new PluginKey<HistoryIsolation>("historyIsolate");
const joinKey = new PluginKey<true>("historyJoin");

/** What an undo or redo transaction carries: the history it leaves. */
interface HistoryMeta {
  redo: boolean;
  historyState: HistoryState;
}

/** The history after `tr`. */
function applyTransaction(history: HistoryState, state: EditorState, tr: Transaction, config: HistoryConfig): HistoryState {
  const meta: HistoryMeta | undefined = tr.getMeta(historyKey);
  if (meta) return meta.historyState;
  const isolate: HistoryIsolation | undefined = tr.getMeta(isolateKey);
  const appended: Transaction | undefined = tr.getMeta("appendedTransaction");
  const before = (history.isolateNext && !appended) || isolate === true || isolate === "before" ? history.isolated() : history;
  const after = record(before, state, tr, config, appended);
  // An edit a plugin appends to an isolated one still goes in its step: only the next one of its own starts one.
  return isolate === true || isolate === "after" || (history.isolateNext && appended) ? after.isolatedAfter() : after;
}

/** `history` with `tr` recorded: in the current undo step, or one of its own. */
function record(history: HistoryState, state: EditorState, tr: Transaction, config: HistoryConfig, appended: Transaction | undefined): HistoryState {
  const preserve = mustPreserveItems(state);
  if (tr.steps.length === 0) {
    return history.selectionMoved || !tr.selectionSet
      ? history
      : new HistoryState(history.done, history.undone, history.prevRanges, history.prevTime, history.prevComposition, true, history.isolateNext);
  }
  const appendedMeta: HistoryMeta | undefined = appended?.getMeta(historyKey);
  if (appendedMeta) {
    // Appended to an undo or redo: in the step it made.
    return appendedMeta.redo
      ? new HistoryState(
          history.done.addTransform(tr, undefined, config.depth, preserve),
          history.undone,
          rangesFor(tr.mapping.maps),
          history.prevTime,
          history.prevComposition,
          history.selectionMoved,
        )
      : new HistoryState(
          history.done,
          history.undone.addTransform(tr, undefined, config.depth, preserve),
          null,
          history.prevTime,
          history.prevComposition,
          history.selectionMoved,
        );
  }
  if (!skipsHistory(tr) && !(appended && skipsHistory(appended))) {
    // Edits in quick succession next to each other, one IME composition's, or those joined, are one step.
    const composition = imeCompositionOf(tr);
    const joined = !!appended || tr.getMeta(joinKey) === true;
    const newGroup =
      history.prevTime === 0 ||
      (!joined &&
        history.prevComposition !== composition &&
        (history.prevTime < (tr.time || 0) - config.newGroupDelay || !isAdjacentTo(tr, history.prevRanges)));
    const prevRanges = appended ? mapRanges(history.prevRanges, tr.mapping) : rangesFor(tr.mapping.maps);
    const done = history.done.addTransform(tr, newGroup ? state.selection.getBookmark() : undefined, config.depth, preserve);
    return new HistoryState(done, Branch.empty, prevRanges, tr.time, composition ?? history.prevComposition, false);
  }
  const rebased: unknown = tr.getMeta("rebased");
  if (typeof rebased === "number" && rebased) {
    // prosemirror-collab rebased this editor's unconfirmed steps over a peer's.
    return new HistoryState(
      history.done.rebased(tr, rebased),
      history.undone.rebased(tr, rebased),
      mapRanges(history.prevRanges, tr.mapping),
      history.prevTime,
      history.prevComposition,
      history.selectionMoved,
      history.isolateNext,
    );
  }
  return new HistoryState(
    history.done.addMaps(tr.mapping.maps),
    history.undone.addMaps(tr.mapping.maps),
    mapRanges(history.prevRanges, tr.mapping),
    history.prevTime,
    history.prevComposition,
    history.selectionMoved,
    history.isolateNext,
  );
}

function isAdjacentTo(tr: Transaction, prevRanges: readonly number[] | null): boolean {
  if (!prevRanges) return false;
  if (!tr.docChanged) return true;
  let adjacent = false;
  tr.mapping.maps[0]?.forEach((start, end) => {
    for (let i = 0; i < prevRanges.length; i += 2) if (start <= (prevRanges[i + 1] ?? 0) && end >= (prevRanges[i] ?? 0)) adjacent = true;
  });
  return adjacent;
}

function rangesFor(maps: readonly StepMap[]): number[] {
  const result: number[] = [];
  for (let i = maps.length - 1; i >= 0 && result.length === 0; i--)
    maps[i]?.forEach((_from, _to, from, to) => {
      result.push(from, to);
    });
  return result;
}

function mapRanges(ranges: readonly number[] | null, mapping: Mapping): number[] | null {
  if (!ranges) return null;
  const result: number[] = [];
  for (let i = 0; i < ranges.length; i += 2) {
    const from = mapping.map(ranges[i] ?? 0, 1);
    const to = mapping.map(ranges[i + 1] ?? 0, -1);
    if (from <= to) result.push(from, to);
  }
  return result;
}

/** A selection in `state` at the end of the first change in `tr` that has a position, else `state`'s. */
function selectionFromChanges(state: EditorState, tr: Transaction): Selection {
  for (let i = 0; i < tr.steps.length; i++) {
    let pos = -1;
    tr.mapping.maps[i]?.forEach((_start, end) => {
      pos = end;
    });
    const step = tr.steps[i];
    if (pos < 0 && (step instanceof AddMarkStep || step instanceof RemoveMarkStep)) pos = step.to;
    if (pos > -1) return Selection.near(state.doc.resolve(pos));
  }
  return state.selection;
}

/** The latest event of one branch, applied to the document and moved onto the other. */
function histTransaction(history: HistoryState, state: EditorState, config: HistoryConfig, redo: boolean): Transaction | null {
  const preserve = mustPreserveItems(state);
  const pop = (redo ? history.undone : history.done).popEvent(state, preserve);
  if (!pop) return null;
  const selection = pop.selection.resolve(pop.transform.doc);
  const start = (history.selectionMoved ? selectionFromChanges(state, pop.transform) : state.selection).getBookmark();
  const added = (redo ? history.done : history.undone).addTransform(pop.transform, start, config.depth, preserve);
  const historyState = new HistoryState(redo ? added : pop.remaining, redo ? pop.remaining : added, null, 0, -1, true);
  const meta: HistoryMeta = { redo, historyState };
  return pop.transform.setSelection(selection).setMeta(historyKey, meta);
}

/**
 * Whether a plugin (a collaboration module's) asks for steps to be kept as they came in
 * (`historyPreserveItems`), so they can be rebased: then no two are merged.
 */
const preserving = new WeakMap<readonly Plugin[], boolean>();
function mustPreserveItems(state: EditorState): boolean {
  let found = preserving.get(state.plugins);
  if (found === undefined) {
    found = state.plugins.some((plugin) => !!plugin.spec.historyPreserveItems);
    preserving.set(state.plugins, found);
  }
  return found;
}

const configOf = (state: EditorState): HistoryConfig | undefined => historyKey.get(state)?.spec.config;

function historyCommand(redo: boolean): Command {
  return (state, dispatch) => {
    const history = historyKey.getState(state);
    const config = configOf(state);
    if (!history || !config || (redo ? history.undone : history.done).eventCount === 0) return false;
    if (dispatch) {
      const tr = histTransaction(history, state, config, redo);
      if (tr) dispatch(tr.scrollIntoView());
    }
    return true;
  };
}

const undoStep = historyCommand(false);
const redoStep = historyCommand(true);

function historyPlugin(config: HistoryConfig): Plugin<HistoryState> {
  return new Plugin<HistoryState>({
    key: historyKey,
    state: {
      init: () => new HistoryState(Branch.empty, Branch.empty, null, 0, -1, false),
      apply: (tr, history, state) => applyTransaction(history, state, tr, config),
    },
    config,
    props: {
      handleDOMEvents: {
        beforeinput(view, event) {
          const command = event.inputType === "historyUndo" ? undo : event.inputType === "historyRedo" ? redo : null;
          if (!command || !view.editable) return false;
          event.preventDefault();
          return command(view.state, view.dispatch, view);
        },
      },
    },
  });
}

/** An edit the history is about to record, for an `UndoGrouping` to place. */
export interface UndoEdit {
  /** The edit. */
  tr: Transaction;
  /** The state it applies to. */
  state: EditorState;
  /** The edit recorded before it, or null for the first. */
  previous: Transaction | null;
  /** `HistoryOptions.newGroupDelay`: how far apart (ms) edits can be and still undo together. */
  delay: number;
}

/**
 * Where an edit goes in the undo history: `"join"` undoes it with the edit before it, wherever each
 * is; `"split"` starts an undo step; `"nearby"` joins it to the edit before when that one is close
 * by in place and time, as ProseMirror groups edits.
 */
export type UndoGrouping = (edit: UndoEdit) => "join" | "split" | "nearby";

/**
 * Whether `tr` is an edit of someone's own for a grouping to place: not a remote one, an undo, or one
 * the history skips, nor one appended or joined to another (`history.join`), which goes in that one's step.
 */
const placed = (tr: Transaction, state: EditorState) =>
  tr.docChanged &&
  !isRemoteTransaction(tr, state) &&
  !skipsHistory(tr) &&
  !tr.getMeta(historyKey) &&
  !tr.getMeta(joinKey) &&
  !tr.getMeta("appendedTransaction");

/** Whether every step of `tr` types or deletes text inside one line, changing no block and no mark. */
function isTyping(tr: Transaction): boolean {
  return tr.steps.every((step, i) => {
    if (!(step instanceof ReplaceStep) || step.slice.openStart || step.slice.openEnd) return false;
    const doc = tr.docs[i];
    if (!doc) return false;
    const $from = doc.resolve(step.from);
    // A closed slice that fits a line holds inline nodes only, so its first tells.
    const inline = step.slice.content.firstChild?.isInline ?? true;
    return inline && $from.parent.inlineContent && $from.sameParent(doc.resolve(step.to));
  });
}

/**
 * Whether `tr` types a space after a word. The space may come with marks the same keystroke set (an
 * autolink on the word before it).
 */
function typesSpaceAfterWord(tr: Transaction, state: EditorState): boolean {
  const [step, ...rest] = tr.steps;
  if (rest.some((s) => !(s instanceof AddMarkStep || s instanceof RemoveMarkStep))) return false;
  if (!(step instanceof ReplaceStep) || step.from !== step.to || step.slice.content.childCount !== 1) return false;
  const typed = step.slice.content.firstChild;
  return !!typed?.isText && /^\s/.test(typed.text ?? "") && /\S$/.test(state.doc.textBetween(Math.max(0, step.from - 1), step.from));
}

/** Options for `history`. */
export interface HistoryOptions {
  /** How many undo steps are kept. Defaults to 200. */
  depth?: number | undefined;
  /** How far apart (ms) edits can be and still undo together. Defaults to 500. */
  newGroupDelay?: number | undefined;
  /** What one undo takes back: one of `history.grouping`, or a grouping of your own. Defaults to `history.grouping.nearby`. */
  group?: UndoGrouping | undefined;
}

const lastEdit = new PluginKey<Transaction | null>("lastEdit");

/** Where `group` places each recorded edit: a split isolates it from the edit before, a join joins it. */
const placeEdits = (group: UndoGrouping, delay: number) =>
  union(
    plugins.of(
      new Plugin<Transaction | null>({
        key: lastEdit,
        state: { init: () => null, apply: (tr, last, state) => (placed(tr, state) ? tr : last) },
      }),
    ),
    dispatchFilter.of((tr, state) => {
      if (!placed(tr, state)) return tr;
      const place = group({ tr, state, previous: lastEdit.getState(state) ?? null, delay });
      return place === "nearby" ? tr : place === "join" ? history.join(tr) : history.isolate(tr, "before");
    }),
  );

/**
 * Undo and redo, run by core's `undo` (⌘Z) and `redo` (⌘⇧Z, ⌘Y) in a mode that edits, and known as
 * such (`isUndoRedo`), grouped as `group` says. It is prosemirror-history's, with the grouping its
 * own: `history.isolate` and `history.join`. Backspace right after a Markdown shortcut taking the
 * shortcut back is core's, with the input rules (`inputRule.of`), so it works without a history too.
 */
export function history({ depth = 200, newGroupDelay = 500, group = history.grouping.nearby }: HistoryOptions = {}) {
  return union(
    plugins.of(historyPlugin({ depth, newGroupDelay })),
    historyTransactions.of((tr) => tr.getMeta(historyKey) !== undefined),
    undo.handler((state, dispatch) => isEditable(state) && undoStep(state, dispatch)),
    redo.handler((state, dispatch) => isEditable(state) && redoStep(state, dispatch)),
    group === history.grouping.nearby ? union() : placeEdits(group, newGroupDelay),
  );
}

/**
 * Close the undo step on a side of `tr`: `"before"`, so `tr` starts a step of its own; `"after"`, so
 * the next edit does (what a plugin appends to `tr` still goes in its step); or both, `true`, the
 * default, as Wordgard's `history.isolate`. Returns `tr`.
 */
history.isolate = (tr: Transaction, side: HistoryIsolation = true): Transaction => tr.setMeta(isolateKey, side);

/**
 * Record `tr` in the undo step before it, however far apart in place and time, as an edit a plugin
 * appends to another is: one undo takes back both. Returns `tr`.
 */
history.join = (tr: Transaction): Transaction => tr.setMeta(joinKey, true);

/** Keep `tr` out of the undo history, as every history reads it (`addToHistory: false`). Returns `tr`. */
history.skip = skipHistory;

/** How many undo steps `state` has. */
history.undoDepth = (state: EditorState): number => historyKey.getState(state)?.done.eventCount ?? 0;

/** How many redo steps `state` has. */
history.redoDepth = (state: EditorState): number => historyKey.getState(state)?.undone.eventCount ?? 0;

/** The undo groupings `history` comes with, for `HistoryOptions.group`. */
history.grouping = {
  /** Edits in quick succession at the same place, as ProseMirror groups them. */
  nearby: () => "nearby",
  /**
   * Every edit in quick succession, wherever it is: the typing and the formatting between it, as a
   * chat box undoes a message's last burst.
   */
  burst: ({ tr, previous, delay }) => (previous && tr.time - previous.time <= delay ? "join" : "split"),
  /**
   * Quick typing alone; every other edit (a block's structure, a mark, a paste) is a step of its own,
   * as a page undoes each Backspace that lifts a list item.
   */
  typing: ({ tr, previous }) => (previous && isTyping(previous) && isTyping(tr) ? "nearby" : "split"),
  /** Typing a word at a time: a space typed after a word starts a step, so the word before it is one of its own. */
  word: ({ tr, state }) => (typesSpaceAfterWord(tr, state) ? "split" : "nearby"),
} as const satisfies Record<string, UndoGrouping>;
