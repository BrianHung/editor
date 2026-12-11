import { type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { type EffectType, effectsOf } from "./effect";
import type { Extension } from "./extension";
import { defineFacet, facetValue } from "./facet";

/**
 * One transaction a view applied, as a listener hears of it: CodeMirror's `ViewUpdate`, one per
 * transaction. Transactions a plugin appended (`appendTransaction`) are heard of too, each on its own.
 */
export interface TransactionUpdate {
  readonly view: EditorView;
  readonly tr: Transaction;
  /** The state before `tr`. */
  readonly startState: EditorState;
  /** The state `tr` made. */
  readonly state: EditorState;
}

/** Called once for each transaction a view applies, after the view shows it. */
export type TransactionListener = (update: TransactionUpdate) => void;

/**
 * Listeners told of every transaction a view applies, as CodeMirror's `EditorView.updateListener`:
 * once each, in order, after the view has drawn the state it made. They are how something happens
 * because of a transaction (a callback runs, focus moves) without the state counting requests for
 * a view to compare: `transactionListeners.of(({ tr, state, view }) => …)`.
 *
 * A listener runs where the view is, never for a state made without one, and hears only what its
 * own view applies: a transaction that brings in another peer's edit is heard of on this peer, but
 * the effects it was dispatched with on the other peer travel with none of it. Don't dispatch from a
 * listener what could be part of the transaction itself; a listener that does gets that transaction
 * too.
 */
export const transactionListeners = defineFacet<TransactionListener>({ static: true, name: "transactionListeners" });

/**
 * A listener for one kind of effect: `listener` gets each value of `type` that a transaction carries,
 * once per effect. An effect that no plugin state reads is an event:
 *
 * ```ts
 * const cancelled = defineEffect<null>();
 * onEffect(cancelled, (_, { view }) => handlersOf(view).onCancel?.());
 * ```
 */
export function onEffect<T>(type: EffectType<T>, listener: (value: T, update: TransactionUpdate) => void): Extension<never, never> {
  return transactionListeners.of((update) => {
    for (const value of effectsOf(update.tr, type)) listener(value, update);
  });
}

/**
 * Where a state is in its editor's run of transactions: the log's plugin value, a new one for each
 * transaction, carried over when the state is reconfigured. `editor` is the same for every state
 * of one editor, from the state it starts with on.
 */
interface Place {
  readonly editor: object;
}

/** A transaction applied, from the place it started at to the one it made. */
interface Entry {
  readonly tr: Transaction;
  readonly startState: EditorState;
  readonly state: EditorState;
  readonly from: Place;
  readonly to: Place;
}

/** How many of an editor's last transactions its log keeps for its view to tell of. */
const LOG_LIMIT = 100;

const key = new PluginKey<Place>("transactions");

/**
 * The last transactions each editor applied, oldest first: beside the states, so that no state
 * holds the ones before it, and a state made without a view (a server, an agent, a dry run) keeps
 * at most `LOG_LIMIT` alive. A dry run's transaction is here too, on a branch no view reaches.
 */
const logs = new WeakMap<object, Entry[]>();
/** The place each view last told its listeners of. */
const told = new WeakMap<EditorView, Place>();
/** Listeners added to one view while it runs (`addTransactionListener`). */
const added = new WeakMap<EditorView, Set<TransactionListener>>();

/**
 * Tell the listeners of every transaction from the place the view last told of to the state it
 * shows now. A view isn't always shown each state in turn (React draws the newest of several
 * dispatched in one task), so the log, not the state before, says what happened.
 */
function tell(view: EditorView) {
  const now = key.getState(view.state);
  const last = told.get(view);
  if (!now || now === last) return;
  told.set(view, now);
  const log = logs.get(now.editor);
  if (!last || last.editor !== now.editor || !log) return;
  // Back from here to the place last told of; more than the log keeps are told from its oldest.
  const pending: Entry[] = [];
  let oldest = log.length;
  for (let at: Place = now, i = log.length - 1; at !== last && i >= 0; i--) {
    const entry = log[i];
    if (entry?.to !== at) continue;
    pending.unshift(entry);
    oldest = i;
    at = entry.from;
  }
  if (!pending.length) return;
  // Told: the log lets go of them, and of everything before them.
  logs.set(
    now.editor,
    log.slice(oldest + 1).filter((e) => !pending.includes(e)),
  );
  const listeners = [...facetValue(view.state, transactionListeners), ...(added.get(view) ?? [])];
  for (const { tr, startState, state } of pending) {
    const update: TransactionUpdate = { view, tr, startState, state };
    for (const listener of listeners) {
      try {
        listener(update);
      } catch (error) {
        // One listener's failure doesn't keep the others from hearing, or break the view's update.
        queueMicrotask(() => {
          throw error;
        });
      }
    }
  }
}

/**
 * Logs each transaction for `transactionListeners`. `resolve` adds it to every editor, so a listener
 * added while it runs (`addTransactionListener`) has a log to hear from.
 */
export const transactionLog = new Plugin<Place>({
  key,
  state: {
    init: () => ({ editor: {} }),
    // The value is a new place; the transaction goes in the editor's log beside the state, as a
    // view's side table would, since nothing else sees every state a transaction makes.
    apply(tr, from, startState, state) {
      const to: Place = { editor: from.editor };
      let log = logs.get(from.editor);
      if (!log) logs.set(from.editor, (log = []));
      log.push({ tr, startState, state, from, to });
      if (log.length > LOG_LIMIT) log.splice(0, log.length - LOG_LIMIT);
      return to;
    },
  },
  view(view) {
    // A view made afresh starts from its state; one whose plugins were swapped carries on where it was.
    const place = key.getState(view.state);
    if (place && !told.has(view)) told.set(view, place);
    tell(view);
    return { update: tell };
  },
});

/**
 * Add a listener to a running view, without reconfiguring its state: for something that comes and
 * goes while the editor runs (a component). Returns the removal. `useEffectListener` in React is
 * built on it. The state must come from `resolve` (or `createState`), which logs transactions.
 */
export function addTransactionListener(view: EditorView, listener: TransactionListener): () => void {
  if (!key.getState(view.state)) throw new Error("addTransactionListener needs a state made with resolve() or createState(), which log its transactions.");
  let set = added.get(view);
  if (!set) added.set(view, (set = new Set()));
  set.add(listener);
  return () => {
    set.delete(listener);
  };
}
