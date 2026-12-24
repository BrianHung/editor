import { type EditorState, PluginKey, type Transaction } from "prosemirror-state";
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
export interface ChangeListenerOptions {
  /** Why the value changed: `sourceOf(tr, before)` by default. A feature that knows better (a list an answer opened, which typing asked for) says so. */
  source?: ((tr: Transaction, before: EditorState, after: EditorState) => ChangeSource) | undefined;
}

/** One listener, told when its value changes; whether it canceled. */
interface Watch {
  readonly field: PluginKey;
  hear(tr: Transaction, before: EditorState, after: EditorState): boolean;
}

const changeListenerFacet = Facet.define<Watch>({ name: "changeListener" });

/**
 * Hear a value a feature keeps in its plugin's state (`field`, the plugin's key) as a transaction
 * would change it, before the change is applied: `changeListener(key, isOpen, onOpenChange)`.
 * `select` reads the value from a state; `undefined` says there is none (a closed list's query),
 * and a change to or from none isn't heard. `details.cancel()` refuses the transaction, or, where
 * it also changed the document, keeps the edit and leaves the feature's own change out: its
 * plugin's `apply` asks `isChangeCanceled(tr, field)`. Listeners are told in precedence order,
 * before `Editor.Root`'s `onStateChange`, by every dispatch (`applyDispatch`); none hears a change
 * one before it canceled. A listener must not dispatch: what it hears isn't applied yet.
 */
export function changeListener<T>(
  field: PluginKey,
  select: (state: EditorState) => T | undefined,
  listener: ChangeListener<T> | undefined,
  { source }: ChangeListenerOptions = {},
): Extension {
  if (!listener) return union();
  return changeListenerFacet.of({
    field,
    hear(tr, before, after) {
      const was = select(before);
      const now = select(after);
      if (was === undefined || now === undefined || Object.is(was, now)) return false;
      const details = changeDetails(source ? source(tr, before, after) : sourceOf(tr, before));
      listener(now, details);
      return details.isCanceled;
    },
  });
}

/** The meta that lists the fields whose change a listener canceled, on a transaction kept for its edit. */
const canceledKey = new PluginKey<readonly PluginKey[]>("canceledChanges");

/**
 * Whether a change listener canceled what `tr` does to the value in `field`'s plugin state, where
 * `tr` also changed the document and so was kept: the plugin's `apply` leaves its own change out.
 */
export const isChangeCanceled = (tr: Transaction, field: PluginKey): boolean => !!tr.getMeta(canceledKey)?.includes(field);

/**
 * @internal Tell the change listeners what `tr`, applied to `before`, would make of their values in
 * `after`. Null where one refused it; otherwise the fields whose change was canceled, which `tr`
 * now says (`isChangeCanceled`), and which apply again without their change.
 */
export function decideChange(tr: Transaction, before: EditorState, after: EditorState): readonly PluginKey[] | null {
  const canceled: PluginKey[] = [];
  for (const watch of changeListenerFacet.get(before)) {
    if (canceled.includes(watch.field) || !watch.hear(tr, before, after)) continue;
    if (!tr.docChanged) return null;
    canceled.push(watch.field);
  }
  if (canceled.length) tr.setMeta(canceledKey, canceled);
  return canceled;
}
