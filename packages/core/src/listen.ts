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
 * A transaction the view's listeners haven't heard of yet, after the one before it. The view drops
 * `prev` once it has told them, so the log holds only what is still to tell, not the whole history.
 */
interface Entry {
  readonly tr: Transaction | null;
  readonly startState: EditorState;
  readonly state: EditorState;
  prev: Entry | null;
}

const key = new PluginKey<Entry>("transactions");

/** The last entry each view told its listeners of. */
const told = new WeakMap<EditorView, Entry>();
/** Listeners added to one view while it runs (`addTransactionListener`). */
const added = new WeakMap<EditorView, Set<TransactionListener>>();

/**
 * Tell the listeners of every transaction since the last entry the view told them of. A view isn't
 * always shown each state in turn (React draws the newest of several dispatched in one task), so
 * the log, not the state before, says what happened.
 */
function tell(view: EditorView) {
  const head = key.getState(view.state);
  const last = told.get(view);
  if (!head || head === last) return;
  told.set(view, head);
  const pending: Entry[] = [];
  for (let entry: Entry | null = head; entry && entry !== last; entry = entry.prev) if (entry.tr) pending.push(entry);
  head.prev = null;
  if (!pending.length) return;
  const listeners = [...facetValue(view.state, transactionListeners), ...(added.get(view) ?? [])];
  for (let i = pending.length - 1; i >= 0; i--) {
    const entry = pending[i];
    if (!entry?.tr) continue;
    const update: TransactionUpdate = { view, tr: entry.tr, startState: entry.startState, state: entry.state };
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
export const transactionLog = new Plugin<Entry>({
  key,
  state: {
    init: (_, state) => ({ tr: null, startState: state, state, prev: null }),
    apply: (tr, prev, startState, state) => ({ tr, startState, state, prev }),
  },
  view(view) {
    // A view made afresh starts from its state; one whose plugins were swapped carries on where it was.
    const head = key.getState(view.state);
    if (head && !told.has(view)) told.set(view, head);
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
