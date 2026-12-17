import { type EditorState, Plugin, PluginKey, type PluginView, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { editorError } from "./diagnostic";
import { Facet, type Extension, facetValue } from "./facet";
import { dispatchFilter, settle } from "./config";
import { type EffectType, effectValues, historyComposition } from "./transaction";

/** One editor's instance, the state it last saw, and how many of the plugin's views hold it. */
interface Live<V> {
  readonly value: V;
  seen: EditorState;
  held: number;
}

/**
 * A plugin's view that lives as long as its editor has the plugin, and that code holding the view
 * reaches with `get`, as CodeMirror's `ViewPlugin`: `new Plugin({ view: completions.view })`.
 */
// prosemirror-view destroys plugin views on any change to the state's plugins as well as on
// `view.destroy()`, and can't tell the two apart, so the instance is destroyed a microtask later,
// once it is clear the editor no longer has the plugin.
export class ViewPlugin<V extends PluginView> {
  /** Each editor's instance; null once it went with its editor, until the editor makes the plugin's view again. */
  private readonly live = new WeakMap<EditorView, Live<V> | null>();
  /** Whether each list of plugins seen has this one. */
  private readonly lists = new WeakMap<readonly Plugin[], boolean>();

  private constructor(private readonly create: (view: EditorView) => V) {}

  /** Define a view plugin, whose instance `create` makes for each editor it is in. */
  static define<V extends PluginView>(create: (view: EditorView) => V): ViewPlugin<V> {
    return new ViewPlugin(create);
  }

  /** The plugin spec's `view`. */
  readonly view = (view: EditorView): PluginView => {
    const live = this.live.get(view) ?? this.make(view);
    live.held++;
    // Made before, or kept through a reconfigure: shown the state it missed.
    if (live.seen !== view.state) {
      const prev = live.seen;
      live.seen = view.state;
      live.value.update?.(view, prev);
    }
    return {
      update: (view, prevState) => {
        live.seen = view.state;
        live.value.update?.(view, prevState);
      },
      destroy: () => {
        live.held--;
        // A reconfigure makes the plugin's view again before this runs.
        queueMicrotask(() => {
          if (this.live.get(view) !== live || live.held) return;
          const destroyed = view.isDestroyed;
          if (!destroyed && this.isIn(view)) return;
          if (destroyed) this.live.set(view, null);
          else this.live.delete(view);
          live.value.destroy?.();
        });
      },
    };
  };

  /** The instance in `view`, made now if need be; null where the editor hasn't the plugin or is destroyed. */
  // Not by `isDestroyed` alone: react-prosemirror's view says so before it mounts, and between a
  // StrictMode unmount and the remount that reuses it.
  get(view: EditorView): V | null {
    const live = this.live.get(view);
    if (live === null || !this.isIn(view)) return null;
    return (live ?? this.make(view)).value;
  }

  private isIn(view: EditorView): boolean {
    const own = view.props.plugins;
    return this.holds(view.state.plugins) || (!!own && this.holds(own));
  }

  /** Whether a list of plugins has this one, asked once per list: a state's is shared by every state of its configuration. */
  private holds(plugins: readonly Plugin[]): boolean {
    let holds = this.lists.get(plugins);
    if (holds === undefined) this.lists.set(plugins, (holds = plugins.some((plugin) => plugin.spec.view === this.view)));
    return holds;
  }

  private make(view: EditorView): Live<V> {
    const live = { value: this.create(view), seen: view.state, held: 0 };
    this.live.set(view, live);
    return live;
  }
}

// How a view applies a transaction: through the dispatch filters, recorded, shown, then told to the listeners.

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

/** Listeners told of each dispatch a view shows, after it draws it, as CodeMirror's `EditorView.updateListener`. */
export const transactionListener = Facet.define<TransactionListener>({ name: "transactionListener" });

/** A listener for each value of `type` a view's transactions carry. */
export function onEffect<T>(type: EffectType<T>, listener: (value: T, update: TransactionUpdate) => void): Extension {
  return transactionListener.of((update) => {
    for (const tr of update.transactions) for (const value of effectValues(tr, type)) listener(value, update);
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

/**
 * What a view applied and hasn't yet told its listeners of, and the state it last told them of. It
 * is kept through a reconfigure, so a view whose plugins were swapped carries on where it was.
 */
class TransactionLog implements PluginView {
  /** What the view applied and hasn't told of, oldest first. */
  private log: Entry[] = [];
  /** Listeners added to this view while it runs (`addTransactionListener`). */
  readonly added = new Set<TransactionListener>();
  private told: EditorState;

  constructor(private readonly view: EditorView) {
    this.told = view.state;
  }

  record(entry: Entry) {
    this.log.push(entry);
    if (this.log.length > LOG_LIMIT) this.log.splice(0, this.log.length - LOG_LIMIT);
  }

  /** Tell the listeners of each dispatch since the state they last heard of. */
  update() {
    const { view } = this;
    const now = view.state;
    const last = this.told;
    const at = key.getState(now);
    if (!at || last === now) return;
    this.told = now;
    const since = key.getState(last);
    // The same place reconfigured. A state made afresh has no entries leading to it, so it is heard as a gap.
    if (!since || since === at) return;
    // Back from here to the place last told of. What was applied after this state stays, for a later draw.
    const pending: Entry[] = [];
    let reached = at;
    let shown = -1;
    for (let i = this.log.length - 1; i >= 0 && reached !== since; i--) {
      const entry = this.log[i];
      if (entry?.to !== reached) continue;
      if (shown < 0) shown = i;
      pending.unshift(entry);
      reached = entry.from;
    }
    this.log = this.log.slice(shown + 1);
    const updates: TransactionUpdate[] = pending.map(({ transactions, startState, state }) => ({ view, transactions, startState, state, gap: false }));
    if (reached !== since) updates.unshift({ view, transactions: [], startState: last, state: pending[0]?.startState ?? now, gap: true });
    const listeners = [...facetValue(now, transactionListener), ...this.added];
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
}

const logs = ViewPlugin.define((view) => new TransactionLog(view));

/**
 * Record that `view` applied `transactions` to `startState`, for its listeners to hear once it
 * shows the result. A view whose state is kept elsewhere calls it from its `dispatchTransaction`.
 */
export function recordTransactions(view: EditorView, startState: EditorState, applied: { state: EditorState; transactions: readonly Transaction[] }) {
  const from = key.getState(startState);
  const to = key.getState(applied.state);
  if (!from || !to || !applied.transactions.length) return;
  logs.get(view)?.record({ transactions: applied.transactions, startState, state: applied.state, from, to });
}

/** The plugin that tells each view's listeners what it applied; `resolveExtension` adds it to every editor. */
export const transactionLog = new Plugin<Place>({
  key,
  state: {
    init: () => ({ editor: {} }),
    apply: (_tr, { editor }) => ({ editor }),
  },
  view: logs.view,
});

/** Add a listener to a running view, returning its removal. */
export function addTransactionListener(view: EditorView, listener: TransactionListener): () => void {
  const log = logs.get(view);
  if (!log)
    throw editorError(
      "core/no-transaction-log",
      "addTransactionListener needs a state made with resolveExtension() or createState(), whose views tell of their transactions.",
    );
  log.added.add(listener);
  return () => {
    log.added.delete(listener);
  };
}

/** `tr` through each dispatch filter, highest priority first, or null when one drops it. */
export function filterDispatch(state: EditorState, tr: Transaction): Transaction | null {
  let next: Transaction | null = tr;
  for (const filter of facetValue(state, dispatchFilter)) {
    next = filter(next, state);
    if (!next) return null;
  }
  return historyComposition(next);
}

/** A view's `dispatchTransaction`: filter the transaction, apply it, record it for the listeners, show it. */
export function dispatchTransaction(this: EditorView, tr: Transaction): void {
  const state = this.state;
  const filtered = filterDispatch(state, tr);
  if (!filtered) return;
  const applied = state.applyTransaction(filtered);
  recordTransactions(this, state, applied);
  this.updateState(settle(applied.state));
}
