import { type Command, type EditorState, PluginKey, type Selection, type Transaction } from "prosemirror-state";
import { type Mappable, Mapping, StepMap, ReplaceStep, type Step } from "prosemirror-transform";
import { Facet } from "./facet";
import { changedMapping } from "./change";

/** A type of state effect, made with `StateEffect.define`: `StateEffect.Type`. */
class StateEffectType<T> {
  /** @internal */
  constructor(
    /** @internal */
    readonly spec: StateEffect.Spec<T>,
  ) {}

  /** An effect of this type holding `value`. */
  of(value: T): StateEffect<T> {
    return new StateEffect(this, value);
  }

  toString(): string {
    return `StateEffect:${this.spec.name}`;
  }
}

/** A value a transaction carries to the plugins that read it, as CodeMirror's `StateEffect`. */
export class StateEffect<T> {
  /** @internal */
  constructor(
    readonly type: StateEffect.Type<T>,
    readonly value: T,
  ) {}

  /** This effect mapped through `mapping`, or undefined when that deletes it. */
  map(mapping: Mappable): StateEffect<T> | undefined {
    const { spec } = this.type;
    const mapped = spec.map ? spec.map(this.value, mapping) : this.value;
    return mapped === undefined ? undefined : mapped === this.value ? this : new StateEffect(this.type, mapped);
  }

  /** Whether this effect is of the given type. */
  is<U>(type: StateEffect.Type<U>): this is StateEffect<U> {
    const own: unknown = this.type;
    return own === type;
  }

  /** Define a new effect type: `StateEffect.define<boolean>({ name: "setOpen" })`. */
  static define<T = null>(spec: StateEffect.Spec<T>): StateEffect.Type<T> {
    return new StateEffectType(spec);
  }

  /** Add effects to `tr`, after those it carries. Returns `tr`. */
  static add(tr: Transaction, ...effects: StateEffect<unknown>[]): Transaction {
    return addEffects(tr, ...effects);
  }

  /** The values of `tr`'s effects of `type`, in order. */
  static valuesOf<T>(tr: Transaction, type: StateEffect.Type<T>): T[] {
    return effectValues(tr, type);
  }
}

export declare namespace StateEffect {
  /** What `StateEffect.define` makes an effect type from. */
  interface Spec<T> {
    /** The type's name, for debugging: `toString` and error messages show it. */
    name: string;
    /** How a value moves through a change: undefined when the change deletes it. Without it, values are kept as they are. */
    map?(value: T, mapping: Mappable): T | undefined;
  }
  /** A type of state effect, made with `StateEffect.define`. */
  type Type<T> = StateEffectType<T>;
}

/** `effects`, each mapped through `mapping`, without those it deletes. */
export function mapEffects(effects: readonly StateEffect<unknown>[], mapping: Mappable): StateEffect<unknown>[] {
  const result: StateEffect<unknown>[] = [];
  for (const effect of effects) {
    const mapped = effect.map(mapping);
    if (mapped) result.push(mapped);
  }
  return result;
}

const effectsKey = new PluginKey("effects");

/** @internal The effects `tr` carries, in the order they were added. */
export function effectsIn(tr: Transaction): readonly StateEffect<unknown>[] {
  return tr.getMeta(effectsKey) ?? [];
}

/** The values of `tr`'s effects of `type`, in order. */
export function effectValues<T>(tr: Transaction, type: StateEffect.Type<T>): T[] {
  const values: T[] = [];
  for (const effect of effectsIn(tr)) if (effect.is(type)) values.push(effect.value);
  return values;
}

/** Replace the effects `tr` carries. */
export const setEffects = (tr: Transaction, effects: readonly StateEffect<unknown>[]): Transaction =>
  tr.setMeta(effectsKey, effects.length ? effects : undefined);

/** Add effects to `tr`, after those it carries. Returns `tr`. */
export function addEffects(tr: Transaction, ...effects: StateEffect<unknown>[]): Transaction {
  return setEffects(tr, [...effectsIn(tr), ...effects]);
}

// Transactions made from others: several commands' as one, and one moved onto a newer state.

/**
 * The meta keys a transaction made in place of another keeps: those ProseMirror's own modules set
 * and read, prosemirror-history's `closeHistory` among them. ProseMirror keeps a transaction's meta
 * private, so a key no module here knows (a plugin's, an app's) isn't kept; what this library marks
 * rides on effects, which are.
 */
const KEPT_META = ["addToHistory", "closeHistory$", "composition", "paste", "pointer", "uiEvent"] as const;

/**
 * Copy `from`'s meta to `to`, for a transaction made in place of another (a rebase, a suggestion's
 * record): each key ProseMirror's modules set (`addToHistory`, `closeHistory`'s, `composition`,
 * `paste`, `pointer`, `uiEvent`) that `from` has, but those in `skip`. Returns `to`.
 */
export function copyMeta(from: Transaction, to: Transaction, skip: readonly string[] = []): Transaction {
  for (const key of KEPT_META) {
    const value: unknown = from.getMeta(key);
    if (value !== undefined && !skip.includes(key)) to.setMeta(key, value);
  }
  return to;
}

/**
 * Give `to`, made in place of `from`, what `from` sets besides its steps: `selection` (`from`'s, as
 * it falls in `to`'s document), its stored marks and its scroll. Returns `to`.
 */
export function carryOver(from: Transaction, to: Transaction, selection: Selection): Transaction {
  to.setSelection(selection);
  if (from.storedMarksSet) to.setStoredMarks(from.storedMarks);
  return from.scrolledIntoView ? to.scrollIntoView() : to;
}

/**
 * Add `next`, made from `tr`'s document, to `tr`: its steps, selection, stored marks, scroll and
 * effects, and its meta when it is a command's own, but `addToHistory`, which is the whole
 * sequence's (`sequence`).
 */
function extendWith(tr: Transaction, next: Transaction, effects: readonly StateEffect<unknown>[], own: boolean): Transaction {
  const carried = [...mapEffects(effectsIn(tr), next.mapping), ...effects];
  for (const step of next.steps) tr.step(step);
  if (next.selectionSet) tr.setSelection(next.selection.map(tr.doc, StepMap.empty));
  if (next.storedMarksSet) tr.setStoredMarks(next.storedMarks);
  if (next.scrolledIntoView) tr.scrollIntoView();
  // An appended transaction's meta is about it alone: a normalizer's `addToHistory: false` isn't the command's.
  if (own) copyMeta(next, tr, ["addToHistory"]);
  return setEffects(tr, carried);
}

/**
 * `tr`, made from an older document, as a transaction on `state`, `applied` being the transactions
 * between. Null when `applied` doesn't reach `tr`'s document or `tr` carries a plugin's meta.
 */
export function rebaseTransaction(tr: Transaction, applied: readonly Transaction[], state: EditorState): Transaction | null {
  const start = applied.findIndex((t) => t.before === tr.before);
  if (start < 0 || state.plugins.some((plugin) => tr.getMeta(plugin) !== undefined)) return null;
  const { steps } = tr;
  // From `tr`'s document back to the one it was made from, then on to `state`'s.
  const mapping = new Mapping();
  for (const step of [...steps].reverse()) mapping.appendMap(step.getMap().invert());
  for (const t of applied.slice(start)) mapping.appendMapping(changedMapping(t));
  const next = state.tr;
  steps.forEach((step, i) => {
    // The step's own inverse is at `inverse`; what follows it is the way to `next.doc`.
    const inverse = steps.length - 1 - i;
    const mapped = step.map(mapping.slice(inverse + 1));
    // A step that applies mirrors its inverse, so the steps after it map through the pair as through nothing.
    if (mapped && !next.maybeStep(mapped).failed) mapping.appendMap(mapped.getMap(), inverse);
  });
  if (tr.selectionSet) next.setSelection(tr.selection.map(next.doc, mapping));
  if (tr.storedMarksSet) next.setStoredMarks(tr.storedMarks);
  if (tr.scrolledIntoView) next.scrollIntoView();
  next.setTime(tr.time);
  copyMeta(tr, next);
  return setEffects(next, mapEffects(effectsIn(tr), mapping));
}

/**
 * A command that runs `commands` in turn, each on the state the ones before it left, and dispatches
 * one transaction. It applies only when every command does.
 *
 * Asked without `dispatch`, it asks each command of `state` itself, not of the state the ones before
 * it would leave, since that state exists only once they run. So it answers whether every command
 * applies now: where one applies only after another, or no longer does, the answer and the run
 * differ. A step that may have nothing left to do is a command that returns true either way.
 *
 * The transaction stays out of the history only when the commands' own do: those that edit, or
 * every one when none edits. A selection step's `addToHistory: false` isn't the edit's after it.
 */
export function sequence(...commands: Command[]): Command {
  return (state, dispatch, view) => {
    if (!dispatch) return commands.every((command) => command(state, undefined, view));
    const tr = state.tr;
    const own: Transaction[] = [];
    let current = state;
    for (const command of commands) {
      const made: Transaction[] = [];
      if (!command(current, (t) => made.push(t), view)) return false;
      for (const t of made) {
        // What plugins append to it (a normalizer) is in the state the next command is given, so in the transaction too.
        // Applied past the mode's guard, which judges the transaction dispatched whole (the suggest mode rewrites it).
        const effects = effectsIn(t);
        const applied = current.applyTransaction(isAllowedDocChange(t) ? t : allowDocChange(t));
        // A filter refused it (a limit, a lock): the whole sequence doesn't apply.
        if (!applied.transactions.length) return false;
        for (const each of applied.transactions) extendWith(tr, each, each === t ? effects : effectsIn(each), each === t);
        own.push(t);
        current = applied.state;
      }
    }
    const edits = own.filter((t) => t.docChanged);
    if ((edits.length ? edits : own).every(skipsHistory)) skipHistory(tr);
    dispatch(tr);
    return true;
  };
}

// Another peer's edits, told apart from this editor's own.

/** The effect that marks a transaction as another peer's edit. */
export const remoteEffect = StateEffect.define<true>({ name: "remoteEffect" });

/** Tests that tell a collaboration binding's own transactions apart, by the binding's plugin key. */
export const remoteTransaction = Facet.define<(tr: Transaction) => boolean>({ name: "remoteTransaction" });

/** Whether `tr` brings in another peer's edit. `state` is any state of the editor. */
export function isRemoteTransaction(tr: Transaction, state: EditorState): boolean {
  if (effectValues(tr, remoteEffect).length) return true;
  for (const recognise of remoteTransaction.get(state)) if (recognise(tr)) return true;
  return false;
}

/** A position to find again after another peer's change: `assoc` -1 to stay after what is before it, 1 before what is after it. */
export interface KeptPosition {
  pos: number;
  assoc: -1 | 1;
}

/**
 * The positions a plugin needs found exactly after another peer's change: a comment's ends, say,
 * which follow the plugin's state (`keptPosition.from(key, …)`). A binding that can follow them
 * (`positionFinder`) keeps them before the change comes.
 */
export const keptPosition = Facet.define<readonly KeptPosition[]>({ name: "keptPosition" });

/**
 * A binding's way to find positions again after another peer's change, where diffing a
 * change written as one step over the whole document can only guess: beside a
 * repeated character it can't tell which one was typed. Given the change, it answers where a kept
 * position went, or null for one it doesn't know.
 */
export const positionFinder = Facet.define<(tr: Transaction, state: EditorState) => ((pos: number, assoc: -1 | 1) => number | null) | null>({
  name: "positionFinder",
});

/** @internal How a binding finds positions again after `tr`, another peer's change, or null when none follows it (`positionFinder`). */
export function positionFinderOf(tr: Transaction, state: EditorState): ((pos: number, assoc: -1 | 1) => number | null) | null {
  for (const find of positionFinder.get(state)) {
    const found = find(tr, state);
    if (found) return found;
  }
  return null;
}

// What an undo history reads from a transaction: whether to record it, and the view's IME composition.

/**
 * Tests that tell undo and redo apart from other edits: the history's (`history` adds
 * it) and a collaboration binding's own undo manager's (`yjsSync`, `loroSync`).
 */
export const historyTransaction = Facet.define<(tr: Transaction) => boolean>({ name: "historyTransaction" });

/**
 * Whether `tr` undoes or redoes an edit made in this editor, by any history it has
 * (`historyTransaction`). Such a transaction is this editor's own, never another peer's, even
 * when a binding applies it as it applies a peer's change. `state` is any state of the editor.
 */
export function isHistoryTransaction(tr: Transaction, state: EditorState): boolean {
  for (const recognise of historyTransaction.get(state)) if (recognise(tr)) return true;
  return false;
}

/**
 * @internal Keep `tr` out of the undo history, as every history reads it (prosemirror-history's,
 * y-prosemirror's and the bindings' `addToHistory: false`): a selection, a view's bookkeeping, or a
 * change undo should step over. Returns the transaction.
 */
export const skipHistory = (tr: Transaction): Transaction => tr.setMeta("addToHistory", false);

/** @internal Whether `tr` is kept out of the undo history (`skipHistory`). */
export const skipsHistory = (tr: Transaction): boolean => tr.getMeta("addToHistory") === false;

/**
 * @internal The IME composition `tr` types text for, by the number the view gives it, or null when an IME
 * didn't make it. A limit or a review lets such text through until the composition ends.
 */
export function imeCompositionOf(tr: Transaction): number | null {
  const id: unknown = tr.getMeta("composition");
  return typeof id === "number" && id > 0 ? id : null;
}

/** Lets a local change through in any mode. */
const allowed = StateEffect.define<true>({ name: "allowed" });

/**
 * Let `tr` through the mode's guard in every mode, `"comment"` and `"view"` too. It is still the
 * person's edit: the suggest mode records it as a suggestion unless it is also marked `markDirect`.
 * Returns `tr`.
 */
export function allowDocChange(tr: Transaction): Transaction {
  return addEffects(tr, allowed.of(true));
}

/** Whether `tr` is marked with `allowDocChange`. */
export const isAllowedDocChange = (tr: Transaction): boolean => effectValues(tr, allowed).length > 0;

/** Marks a change that goes in as it is, never as a suggestion. */
const direct = StateEffect.define<true>({ name: "direct" });

/**
 * Mark `tr` as an edit that can't be a suggestion: the suggest mode and `proposeEdit` let it in as
 * it is (a move to another page, whose rejected deletion would leave the blocks in both places).
 * It passes the mode's guard only with `allowDocChange` too. Returns `tr`.
 */
export function markDirect(tr: Transaction): Transaction {
  return addEffects(tr, direct.of(true));
}

/** @internal Whether `tr` is marked with `markDirect`. */
export const isDirectEdit = (tr: Transaction): boolean => effectValues(tr, direct).length > 0;

/**
 * Mark `tr` as the app's own bookkeeping (an upload's source going in, a link's title): every mode
 * lets it through (`allowDocChange`), none records it as a suggestion (`markDirect`), and no undo
 * takes it back (`skipHistory`). Returns `tr`.
 */
export const markBookkeeping = (tr: Transaction): Transaction => skipHistory(markDirect(allowDocChange(tr)));
