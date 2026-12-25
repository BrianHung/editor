import type { EditorState, PluginKey, Transaction } from "prosemirror-state";
import { type Extension, Facet, union } from "./facet";
import { isRemoteTransaction } from "./origin";

// Why the editor changed, and the listeners that hear a change before it is kept: the reason, the
// DOM event behind it, and a way to refuse it. Base UI's change details, as editor state.

/**
 * Why a change happened: a key, the pointer, typing, a paste, a drop or a cut, another peer's edit,
 * or code that ran a command with no person behind it; or a reason of a feature's own (`"focus-out"`).
 */
export type ChangeReason = "keyboard" | "pointer" | "input" | "paste" | "drop" | "cut" | "remote" | "imperative" | (string & {});

/** What started a change: its reason and the DOM event, which a command that makes the change takes. */
export interface ChangeSource<Reason extends string = ChangeReason> {
  reason: Reason;
  event?: Event | undefined;
}

/**
 * What a listener hears with a new value: why it changed, the event behind it, and `cancel()`,
 * which refuses the change.
 */
export interface ChangeDetails<Reason extends string = ChangeReason> {
  readonly reason: Reason;
  readonly event: Event | undefined;
  /** Refuse the change: the value stays as it was, and no listener after this one hears it. */
  cancel(): void;
  /** Whether a listener called `cancel()`. */
  readonly isCanceled: boolean;
}

/** @internal Details for a change from `source`, not yet canceled. */
export function changeDetails<Reason extends string>({ reason, event }: ChangeSource<Reason>): ChangeDetails<Reason> {
  let canceled = false;
  return {
    reason,
    event,
    cancel: () => {
      canceled = true;
    },
    get isCanceled() {
      return canceled;
    },
  };
}

/** The meta a transaction carries when what made it is known: a key's command, a part's press, a feature's own reason. */
const sourceKey = "editorSource";

/** @internal The meta a binding gives a transaction made while the view handled a DOM event (`viewEventOf`). */
export const viewEventKey = "editorViewEvent";

/**
 * `tr`, marked as made from `source`: the key or the press behind it, or a feature's own reason
 * (`"focus-out"`), which `sourceOf` reads first. The editor's keymaps mark what their commands
 * dispatch with the key. Returns `tr`.
 */
export const markSource = (tr: Transaction, source: ChangeSource): Transaction => tr.setMeta(sourceKey, source);

const marked = (tr: Transaction): ChangeSource | undefined => tr.getMeta(sourceKey);

/**
 * Why `tr` was made, and the DOM event behind it: as it was marked (`markSource`); from the metas
 * ProseMirror's view sets (the pointer set its selection, or a paste, drop or cut made it); another
 * peer's edit (`isRemoteTransaction`, by `state`'s bindings); or the DOM event the view was
 * handling as it was dispatched, which the bindings give it (typing is `"input"`). Anything else is
 * `"imperative"`: code with no person behind it.
 */
export function sourceOf(tr: Transaction, state: EditorState): ChangeSource {
  const source = marked(tr);
  if (source) return source;
  const during: ChangeSource | undefined = tr.getMeta(viewEventKey);
  if (tr.getMeta("pointer")) return { reason: "pointer", event: during?.event };
  const ui: unknown = tr.getMeta("uiEvent");
  if (ui === "paste" || ui === "drop" || ui === "cut") return { reason: ui, event: during?.event };
  if (tr.getMeta("composition") !== undefined) return { reason: "input", event: during?.event };
  if (isRemoteTransaction(tr, state)) return { reason: "remote" };
  return during ?? { reason: "imperative" };
}

/** What a feature's listener is: told a value as it changes, with why, and able to cancel it. */
export type ChangeListener<T, Reason extends string = ChangeReason> = (value: T, details: ChangeDetails<Reason>) => void;

/** Options for `changeListener`. */
export interface ChangeListenerOptions<V = unknown> {
  /**
   * Why the value changed: `sourceOf(tr, before)` by default. A feature that knows better (a list an
   * answer opened, which typing asked for) says so from its plugin's new `value`.
   */
  source?: ((tr: Transaction, before: EditorState, value: V) => ChangeSource) | undefined;
}

/** One listener, told when its value changes; whether it canceled. */
interface Watch {
  readonly field: PluginKey;
  hear(tr: Transaction, change: ProposedChange<unknown>): boolean;
}

const changeListenerFacet = Facet.define<Watch>({ name: "changeListener" });

/**
 * Hear a value a feature keeps in its plugin's state (`field`, the plugin's key) as a transaction
 * changes it, before the change is kept: `changeListener(key, (value) => !!value.open, onOpenChange)`.
 * `select` reads the value from the plugin's state, and the state it is in (the new one has its
 * document and selection); `undefined` says there is none (a closed list's query), and a change to
 * or from none isn't heard. The plugin's `apply` asks `isChangeCanceled`, which tells the listeners;
 * `details.cancel()` leaves the feature's change out, and the rest of the transaction (its edit,
 * its selection) is kept. Listeners are told in precedence order, once for each transaction a
 * dispatch applies (`applyDispatch`), before `Editor.Root`'s `onStateChange`; none hears a change
 * one before it canceled. A listener must not dispatch: what it hears isn't applied yet.
 */
export function changeListener<V, T>(
  field: PluginKey<V>,
  select: (value: V, state: EditorState) => T | undefined,
  listener: ChangeListener<T> | undefined,
  { source }: ChangeListenerOptions<V> = {},
): Extension {
  if (!listener) return union();
  return changeListenerFacet.of({
    field,
    hear(tr, { value, next, before, after }: ProposedChange<V>) {
      const was = select(value, before);
      const now = select(next, after);
      if (was === undefined || now === undefined || Object.is(was, now)) return false;
      const details = changeDetails(source ? source(tr, before, next) : sourceOf(tr, before));
      listener(now, details);
      return details.isCanceled;
    },
  });
}

/** What a plugin's `apply` would make of its value: `value` before `tr`, in `before`, and `next`, in `after`, the state being made. */
export interface ProposedChange<V> {
  readonly value: V;
  readonly next: V;
  readonly before: EditorState;
  readonly after: EditorState;
}

/** Whether a dispatch is applying, so its change listeners hear what plugins make of their values. */
let hearing = 0;

/** @internal Run `apply` with the change listeners hearing what the plugins' `apply` make: a dispatch's, never a state's made aside. */
export function hearingChanges<T>(apply: () => T): T {
  hearing++;
  try {
    return apply();
  } finally {
    hearing--;
  }
}

/**
 * In `field`'s plugin's `apply`: tell the change listeners on `field` what `tr` does to its value,
 * and whether one canceled it, in which case `apply` returns the value without its own change
 * (the old one, or for a transaction that edits, the old one mapped through the edit).
 * `apply: (tr, value, before, after) => { const next = …; return isChangeCanceled(tr, key, { value, next, before, after }) ? value : next; }`.
 * Each listener hears each change once, as the dispatch applies it; outside a dispatch (a state
 * applied in a test or on a server) none is told, and it is false.
 */
export function isChangeCanceled<V>(tr: Transaction, field: PluginKey<V>, change: ProposedChange<V>): boolean {
  if (!hearing || change.value === change.next) return false;
  for (const watch of changeListenerFacet.get(change.before)) if (watch.field === field && watch.hear(tr, change)) return true;
  return false;
}
