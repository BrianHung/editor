import { type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { type EffectType, effectsOf } from "./effect";
import type { Extension } from "./extension";
import { defineFacet, facetValue } from "./facet";

/** One dispatch a view showed, as a listener hears it: CodeMirror's `ViewUpdate`. */
export interface TransactionUpdate {
  readonly view: EditorView;
  /** The transactions applied, the dispatched one and those appended to it. Empty in a gap. */
  readonly transactions: readonly Transaction[];
  /** The state before them. */
  readonly startState: EditorState;
  /** The state they made. */
  readonly state: EditorState;
  /** Whether the view reached `state` by transactions that weren't recorded. */
  readonly gap: boolean;
}

/** Called once for each dispatch a view shows, after the view shows it. */
export type TransactionListener = (update: TransactionUpdate) => void;

/**
 * The listeners a view tells of each dispatch it shows, in order, after drawing it: CodeMirror's
 * `EditorView.updateListener`.
 */
export const transactionListeners = defineFacet<TransactionListener>({ static: true, name: "transactionListeners" });

/**
 * A listener for each value of an effect type that a view's transactions carry:
 * `onEffect(cancelled, (_, { view }) => handlersOf(view).onCancel?.())`.
 */
export function onEffect<T>(type: EffectType<T>, listener: (value: T, update: TransactionUpdate) => void): Extension<never, never> {
  return transactionListeners.of((update) => {
    for (const tr of update.transactions) for (const value of effectsOf(tr, type)) listener(value, update);
  });
}

/** A state's place in its editor's run of transactions; `editor` is shared by the run. */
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
 * Record that `view` applied `transactions` to `startState`, for its listeners to hear once it
 * shows the result. A view whose state is kept elsewhere calls it from its `dispatchTransaction`.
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

/** Tell `view`'s listeners of each dispatch since the state they last heard of. */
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

/** The plugin that tells each view's listeners what it applied; `resolve` adds it to every editor. */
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

/** Add a listener to a running view, returning its removal. */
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
