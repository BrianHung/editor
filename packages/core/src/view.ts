import { type EditorState, Plugin, PluginKey, type PluginView, type Transaction } from "prosemirror-state";
import { Mapping } from "prosemirror-transform";
import type { EditorView } from "prosemirror-view";
import { editorError } from "./diagnostic";
import { asExtension, Facet, type Extension } from "./facet";
import { correction as correctionFacet, plugin } from "./extension";
import { StateEffect, effectsIn, effectValues } from "./transaction";
import { allowDocChange } from "./mode";
import { isRemoteTransaction, isHistoryTransaction } from "./origin";

/** One editor's instance, the state it last saw, and how many of the plugin's views hold it. */
interface Live<V> {
  readonly value: V;
  seen: EditorState;
  held: number;
}

/**
 * A plugin's view that lives as long as its editor has the plugin, and that code holding the view
 * reaches with `get`. It is an extension: `union(completions, …)`
 * adds a plugin with its view to the editor.
 */
export class ViewPlugin<V extends PluginView> implements Extension {
  /** Marks it as an extension, as every `Extension` is: never set. */
  declare readonly extension?: never;
  /** Each editor's instance; null once it went with its editor, until the editor makes the plugin's view again. */
  private readonly live = new WeakMap<EditorView, Live<V> | null>();
  /** Whether each list of plugins seen has this one. */
  private readonly lists = new WeakMap<readonly Plugin[], boolean>();

  private constructor(
    private readonly create: (view: EditorView) => V,
    /** @internal */
    readonly name: string,
  ) {
    // Made when an editor is first built with it: `plugin` may not be defined yet as this module loads.
    asExtension(this, () => plugin.of(new Plugin({ view: this.view })));
  }

  /** Define a view plugin, whose instance `create` makes for each editor it is in. */
  static define<V extends PluginView>(create: (view: EditorView) => V, spec: ViewPlugin.Spec): ViewPlugin<V> {
    return new ViewPlugin(create, spec.name);
  }

  toString(): string {
    return `ViewPlugin:${this.name}`;
  }

  /** @internal The plugin spec's `view`, for a plugin of a package's own that also holds state or props. */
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
        // prosemirror-view destroys every plugin view when the plugins change, after taking the new
        // state, and makes the kept ones again; `view.destroy()` keeps the state it had. So a new
        // state that still has the plugin is a reconfigure that keeps this instance.
        if (live.held || (view.state !== live.seen && this.isIn(view))) return;
        if (this.live.get(view) === live) this.live.set(view, null);
        live.value.destroy?.();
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

export declare namespace ViewPlugin {
  /** What `ViewPlugin.define` makes a view plugin from. */
  interface Spec {
    /** Its name, for debugging. */
    name: string;
  }
}

/**
 * A layout read and the DOM write that follows from it, run in a view's next measure.
 */
export interface MeasureRequest<T> {
  /** Requests with the same key are one: a later one replaces the one still waiting. */
  readonly key?: unknown;
  /** Read the layout. It must not write to the DOM. */
  read(view: EditorView): T;
  /** Write to the DOM from what `read` returned. It must not read the layout. */
  write?(measure: T, view: EditorView): void;
}

/** A request waiting for the measure: its key, and its read, which returns its write. */
interface Pending {
  readonly key: unknown;
  readonly read: () => () => void;
}

/** Report a request's failure without stopping the others, or the view. */
const report = (error: unknown) =>
  queueMicrotask(() => {
    throw error;
  });

/** A view's measure cycle: what waits for its next frame, and the frame. Destroyed with the view. */
class Measure implements PluginView {
  private pending: Pending[] = [];
  private frame: number | null = null;
  private readonly win: (Window & typeof globalThis) | null;

  constructor(private readonly view: EditorView) {
    this.win = view.dom.ownerDocument.defaultView;
  }

  request(request: Pending) {
    const at = request.key === undefined ? -1 : this.pending.findIndex((p) => p.key === request.key);
    if (at < 0) this.pending.push(request);
    else this.pending[at] = request;
    if (this.frame === null && this.win) this.frame = this.win.requestAnimationFrame(this.run);
  }

  /** Every read, then every write, so no write makes a later read lay the page out again. */
  readonly run = () => {
    if (this.frame !== null) this.win?.cancelAnimationFrame(this.frame);
    this.frame = null;
    const pending = this.pending;
    this.pending = [];
    if (this.view.isDestroyed) return;
    const writes: (() => void)[] = [];
    for (const { read } of pending) {
      try {
        writes.push(read());
      } catch (error) {
        report(error);
      }
    }
    for (const write of writes) {
      try {
        write();
      } catch (error) {
        report(error);
      }
    }
  };

  destroy() {
    if (this.frame !== null) this.win?.cancelAnimationFrame(this.frame);
    this.frame = null;
    this.pending = [];
  }
}

const measures = ViewPlugin.define((view) => new Measure(view), { name: "measures" });

/** The plugin that runs each view's measure cycle; `resolveExtension` adds it to every editor. */
export const measureCycle = new Plugin({ view: measures.view });

/**
 * Read `view`'s layout and then write from it in the next animation frame, batched with every other
 * request: all reads first, then all writes. A plugin's
 * `update` and a transaction listener measure through it rather than reading the layout as the view
 * draws. Nothing runs once the view is destroyed, and nothing runs in an editor without
 * `resolveExtension`'s plugins.
 */
export function requestMeasure<T>(view: EditorView, request: MeasureRequest<T>): void {
  measures.get(view)?.request({
    key: request.key,
    read: () => {
      const measure = request.read(view);
      return () => request.write?.(measure, view);
    },
  });
}

/** Run `view`'s waiting measure now, rather than in the next frame: for a test, or before reading a result of it. */
requestMeasure.flush = (view: EditorView): void => measures.get(view)?.run();

// How a view applies a transaction: through the dispatch filters, recorded, shown, then told to the listeners.

/** One dispatch a view showed, as a listener hears it. */
export interface TransactionUpdate {
  readonly view: EditorView;
  /** The transactions applied, the dispatched one and those appended to it. Empty when `untracked`. */
  readonly transactions: readonly Transaction[];
  /** The state before them. */
  readonly startState: EditorState;
  /** The state they made. */
  readonly state: EditorState;
  /** Whether the view reached `state` by transactions that weren't recorded. */
  readonly untracked: boolean;
}

/** Called once for each dispatch a view shows, after the view shows it. */
export type TransactionListener = (update: TransactionUpdate) => void;

/** Listeners told of each dispatch a view shows, after it draws it. */
export const transactionListener = Facet.define<TransactionListener>({ name: "transactionListener" });

/** A listener for each value of `type` a view's transactions carry. */
export function effectListener<T>(type: StateEffect.Type<T>, listener: (value: T, update: TransactionUpdate) => void): Extension {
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

/**
 * Text for screen readers to say, from a live region the view owns: for what a person sees happen but a screen reader wouldn't say, such as how
 * many blocks are selected, or which option a list highlights. Add it to the transaction that does
 * it, in the editor's words (`phrase`). Said politely, once the view shows the transaction. An empty
 * text says nothing and clears what was said, once what it was about is gone (a list closed).
 */
export const announce = StateEffect.define<string>({ name: "announce" });

/**
 * What a screen reader hears of a state, rather than of an edit: given the state a view showed and
 * the one it shows now, the text to say, "" to clear what was said, or null for nothing. Said once
 * the view's state rests (150ms with no other), so a highlight arrowed past several options says
 * only the last, and no transaction carries it: `announcement.of((before, after) => …)`. For
 * what an edit did (a block folded), add `announce` to its transaction instead.
 */
export const announcement = Facet.define<(before: EditorState, after: EditorState) => string | null>({ name: "announcement" });

/** How long a state rests before what `announcement` says of it is said. */
const REST = 150;

/**
 * A view's live region: out of sight, on the page from the time the view is made, so a screen reader
 * is already listening when the first announcement comes. It is outside the editable element, which
 * holds only the document.
 */
class Announcer implements PluginView {
  private readonly region: HTMLElement;

  constructor(view: EditorView) {
    const doc = view.dom.ownerDocument;
    this.region = doc.createElement("div");
    this.region.setAttribute("role", "status");
    this.region.setAttribute("data-slot", "editor-announcer");
    this.region.style.cssText = "position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap";
    doc.body.append(this.region);
  }

  private resting: ReturnType<typeof setTimeout> | undefined;
  /** The state last described, and the one before the changes since, for `announcement`. */
  private described: EditorState | null = null;

  /** Describe `state`, which follows `before`, once it rests: what `announcement` says of the change. */
  describe(before: EditorState, state: EditorState) {
    const from = this.described ?? before;
    clearTimeout(this.resting);
    if (!announcement.get(state).length) return;
    this.resting = setTimeout(() => {
      this.described = null;
      const said = announcement.get(state).map((describe) => describe(from, state));
      this.say(said.filter((text): text is string => text !== null));
    }, REST);
    this.described = from;
  }

  /** Say `messages`, in place of what was said before: each a new node, so words said again are heard again. */
  say(messages: readonly string[]) {
    if (!messages.length) return;
    this.region.textContent = "";
    for (const message of messages) {
      if (!message) continue;
      const line = this.region.ownerDocument.createElement("div");
      line.textContent = message;
      this.region.append(line);
    }
  }

  destroy() {
    clearTimeout(this.resting);
    this.region.remove();
  }
}

const announcers = ViewPlugin.define((view) => new Announcer(view), { name: "announcements" });

/** The plugin that owns each view's live region for `announce`; `resolveExtension` adds it to every editor. */
export const announcements = new Plugin({ view: announcers.view });

/** How many dispatches a view keeps for its listeners before it draws: past this, the oldest are heard as one untracked update. */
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
    // The same place reconfigured. A state made afresh has no entries leading to it, so it is heard as untracked.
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
    const updates: TransactionUpdate[] = pending.map(({ transactions, startState, state }) => ({ view, transactions, startState, state, untracked: false }));
    if (reached !== since) updates.unshift({ view, transactions: [], startState: last, state: pending[0]?.startState ?? now, untracked: true });
    const listeners = [...transactionListener.get(now), ...this.added];
    for (const update of updates) {
      const announcer = announcers.get(view);
      announcer?.say(update.transactions.flatMap((tr) => effectValues(tr, announce)));
      announcer?.describe(update.startState, update.state);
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
}

const logs = ViewPlugin.define((view) => new TransactionLog(view), { name: "transactionLogs" });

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

/** Marks a transaction whose corrections ran as it was built, so `correctionsAfter` leaves it alone. */
export const correctedKey = new PluginKey<true>("corrected");

/**
 * The corrections of a transaction applied without a view's dispatch (`state.apply` in a test, a
 * server's transform), so no state breaks an invariant however it was made. ProseMirror can't add
 * steps to a transaction as it applies, so the transaction is built again from the state before it,
 * corrected, and the steps the corrections add follow it as one appended transaction, in the same
 * undo event. It comes right after the configuration's own plugin, so it is the first to see a
 * transaction, before any other plugin appends one.
 */
export const correctionsAfter = new Plugin({
  appendTransaction(trs, oldState, newState) {
    const [tr] = trs;
    if (trs.length !== 1 || !tr || tr.getMeta(correctedKey) || tr.getMeta("appendedTransaction")) return null;
    if (!correctionFacet.get(oldState).length || isRemoteTransaction(tr, oldState) || isHistoryTransaction(tr, oldState)) return null;
    const again = oldState.tr;
    for (const step of tr.steps) again.step(step);
    // The same selection in the document built again: any selection class maps, where only registered ones read back from JSON.
    if (tr.selectionSet) again.setSelection(tr.selection.map(again.doc, new Mapping()));
    const effects = effectsIn(tr);
    if (effects.length) StateEffect.add(again, ...effects);
    for (const correction of correctionFacet.get(oldState)) correction(again, oldState);
    if (again.steps.length === tr.steps.length) return null;
    // In the mode's guard as the edit it corrects, which the guard let through.
    const out = allowDocChange(newState.tr.setMeta(correctedKey, true));
    for (const step of again.steps.slice(tr.steps.length)) out.step(step);
    return out;
  },
});
