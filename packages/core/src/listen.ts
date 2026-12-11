import { type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { type EffectType, effectsOf } from "./effect";
import type { Extension } from "./extension";
import { defineFacet, facetValue } from "./facet";

/**
 * What a view was shown, as a listener hears of it: CodeMirror's `ViewUpdate`, one per dispatch. A
 * view isn't always shown each state in turn (React draws the newest of several dispatched in one
 * task), but each dispatch is heard of on its own, in order.
 */
export interface TransactionUpdate {
  readonly view: EditorView;
  /**
   * The transactions applied, in order: the one dispatched, and any a plugin appended to it
   * (`appendTransaction`). Empty when `gap` is.
   */
  readonly transactions: readonly Transaction[];
  /** The state before them. */
  readonly startState: EditorState;
  /** The state they made. */
  readonly state: EditorState;
  /**
   * The view went from `startState` to `state` by transactions that weren't recorded: a state given
   * it with `updateState` rather than through `dispatchTransaction`, or more dispatches before it drew
   * than are kept. What changed is only in the two states.
   */
  readonly gap: boolean;
}

/** Called once for each dispatch a view shows, after the view shows it. */
export type TransactionListener = (update: TransactionUpdate) => void;

/**
 * Listeners told of every transaction a view applies, as CodeMirror's `EditorView.updateListener`:
 * once for each dispatch, in order, after the view has drawn the state it made. They are how
 * something happens because of a transaction (a callback runs, focus moves) without the state
 * counting requests for a view to compare: `transactionListeners.of(({ transactions, state, view }) => …)`.
 *
 * The view records what it applies where it applies it, in its `dispatchTransaction`: give a plain
 * view core's (`new EditorView(place, { state, dispatchTransaction })`), and a view whose state you
 * keep yourself calls `logTransactions`. `Editor.Root` does. A state given to the view any other way is
 * heard of as a `gap`.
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
    for (const tr of update.transactions) for (const value of effectsOf(tr, type)) listener(value, update);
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

/** One dispatch a view applied, from the place it started at to the one it made. */
interface Entry {
  readonly transactions: readonly Transaction[];
  readonly startState: EditorState;
  readonly state: EditorState;
  readonly from: Place;
  readonly to: Place;
}

/** How many dispatches a view keeps for its listeners before it draws: past this, the oldest are a gap. */
const LOG_LIMIT = 100;

const key = new PluginKey<Place>("transactions");

/** What each view applied and hasn't yet told its listeners of, oldest first. */
const logs = new WeakMap<EditorView, Entry[]>();
/** The state each view last told its listeners of. */
const told = new WeakMap<EditorView, EditorState>();
/** Listeners added to one view while it runs (`addTransactionListener`). */
const added = new WeakMap<EditorView, Set<TransactionListener>>();

/**
 * Record that `view` applied `transactions` to `startState`, making `state`, for its listeners to hear
 * once it shows that state: `applied` is what `startState.applyTransaction(tr)` returns. Core's
 * `dispatchTransaction` and `Editor.Root` call it; call it in the `dispatchTransaction` of a view whose
 * state you keep yourself (react-prosemirror's `ProseMirror`):
 *
 * ```ts
 * function dispatchTransaction(this: EditorView, tr: Transaction) {
 *   const applied = state.applyTransaction(tr);
 *   logTransactions(this, state, applied);
 *   setState(applied.state);
 * }
 * ```
 */
export function logTransactions(view: EditorView, startState: EditorState, applied: { state: EditorState; transactions: readonly Transaction[] }) {
  const from = key.getState(startState);
  const to = key.getState(applied.state);
  if (!from || !to || !applied.transactions.length) return;
  let log = logs.get(view);
  if (!log) logs.set(view, (log = []));
  log.push({ transactions: applied.transactions, startState, state: applied.state, from, to });
  if (log.length > LOG_LIMIT) log.splice(0, log.length - LOG_LIMIT);
}

/**
 * Tell the listeners of every dispatch from the state the view last told of to the one it shows now,
 * and of a gap where the log doesn't reach back that far.
 */
function tell(view: EditorView) {
  const now = view.state;
  const last = told.get(view);
  const at = key.getState(now);
  if (!at || last === now) return;
  told.set(view, now);
  const since = last && key.getState(last);
  // The same place reconfigured, or a state made afresh (new content), which is where the editor starts rather than a change.
  if (!since || since === at || since.editor !== at.editor) return;
  // Back from here to the place last told of. What was applied after this state stays, for a later draw.
  const log = logs.get(view) ?? [];
  const pending: Entry[] = [];
  let reached = at;
  let shown = -1;
  for (let i = log.length - 1; i >= 0 && reached !== since; i--) {
    const entry = log[i];
    if (entry?.to !== reached) continue;
    if (shown < 0) shown = i;
    pending.unshift(entry);
    reached = entry.from;
  }
  logs.set(view, log.slice(shown + 1));
  const updates: TransactionUpdate[] = pending.map(({ transactions, startState, state }) => ({ view, transactions, startState, state, gap: false }));
  if (reached !== since) updates.unshift({ view, transactions: [], startState: last, state: pending[0]?.startState ?? now, gap: true });
  const listeners = [...facetValue(now, transactionListeners), ...(added.get(view) ?? [])];
  for (const update of updates)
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

/**
 * Tells each view's listeners what it applied. `resolve` adds it to every editor, so a listener
 * added while it runs (`addTransactionListener`) has a log to hear from. Its state is only where a
 * state is in its editor's run; the transactions are recorded where they are dispatched.
 */
export const transactionLog = new Plugin<Place>({
  key,
  state: {
    init: () => ({ editor: {} }),
    apply: (_tr, { editor }) => ({ editor }),
  },
  view(view) {
    // A view made afresh starts from its state; one whose plugins were swapped carries on where it was.
    if (!told.has(view)) told.set(view, view.state);
    tell(view);
    return { update: tell };
  },
});

/**
 * Add a listener to a running view, without reconfiguring its state: for something that comes and
 * goes while the editor runs (a component). Returns the removal. `useEffectListener` in React is
 * built on it. The state must come from `resolve` (or `createState`), whose editors log their transactions.
 */
export function addTransactionListener(view: EditorView, listener: TransactionListener): () => void {
  if (!key.getState(view.state))
    throw new Error("addTransactionListener needs a state made with resolve() or createState(), whose views tell of their transactions.");
  let set = added.get(view);
  if (!set) added.set(view, (set = new Set()));
  set.add(listener);
  return () => {
    set.delete(listener);
  };
}
