import type { EditorState, Transaction } from "prosemirror-state";
import { isRemoteTransaction } from "./origin";

// Why the editor changed, for listeners that hear a change before it is kept: the reason, the DOM
// event behind it, and a way to refuse it. Base UI's change details, as editor state.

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
 * which keeps the value as it was.
 */
export interface ChangeDetails<Reason extends string = ChangeReason> {
  readonly reason: Reason;
  readonly event: Event | undefined;
  /** Keep the value as it was. */
  cancel(): void;
  /** Whether a listener called `cancel()`. */
  readonly isCanceled: boolean;
}

/** Details for a change from `source`, not yet canceled. */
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

/**
 * `tr`, marked as made from `source`: the key or the press behind it, or a feature's own reason
 * (`"focus-out"`), which `reasonOf` and `sourceOf` read first. The editor's keymaps mark what
 * their commands dispatch with the key. Returns `tr`.
 */
export const markSource = (tr: Transaction, source: ChangeSource): Transaction => tr.setMeta(sourceKey, source);

const marked = (tr: Transaction): ChangeSource | undefined => tr.getMeta(sourceKey);

/**
 * Why `tr` was made: as it was marked (`markSource`), or from the metas ProseMirror's view sets: the
 * pointer set its selection, or a paste, drop or cut made it; or another peer's edit brought it
 * (`isRemoteTransaction`, by `state`'s bindings). Anything else is `"imperative"`: the text a
 * person types carries no mark of its own, so a feature that knows typing (a completion's query)
 * says `"input"` itself.
 */
export function reasonOf(tr: Transaction, state: EditorState): ChangeReason {
  const source = marked(tr);
  if (source) return source.reason;
  if (tr.getMeta("pointer")) return "pointer";
  const ui: unknown = tr.getMeta("uiEvent");
  if (ui === "paste" || ui === "drop" || ui === "cut") return ui;
  if (tr.getMeta("composition") !== undefined) return "input";
  return isRemoteTransaction(tr, state) ? "remote" : "imperative";
}

/** What made `tr`: its reason (`reasonOf`) and the event marked on it, if any. */
export const sourceOf = (tr: Transaction, state: EditorState): ChangeSource => ({
  reason: reasonOf(tr, state),
  event: marked(tr)?.event,
});

/** What a feature's listener is: told a value as it changes, with why, and able to cancel it. */
export type ChangeListener<T, Reason extends string = ChangeReason> = (value: T, details: ChangeDetails<Reason>) => void;

/**
 * Tell each of `listeners` that the value is now `value`, with one details made from `source`
 * that they share, so one listener's `cancel()` is the others' too. Whether one canceled.
 */
export function tellChange<T, Reason extends string>(
  listeners: readonly (ChangeListener<T, Reason> | undefined)[],
  value: T,
  source: ChangeSource<Reason>,
): boolean {
  const details = changeDetails(source);
  for (const listener of listeners) listener?.(value, details);
  return details.isCanceled;
}
