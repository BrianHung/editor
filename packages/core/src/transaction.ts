import { type EditorState, PluginKey, type Selection, type Transaction } from "prosemirror-state";
import { type Mappable, Mapping } from "prosemirror-transform";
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

/** A value a transaction carries to the plugins that read it, typed and mapped through its changes. */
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
const KEPT_META = ["addToHistory", "closeHistory$", "composition", "editorSource", "editorViewEvent", "paste", "pointer", "uiEvent"] as const;

/**
 * Copy `from`'s meta to `to`, for a transaction made in place of another (a rebase, a suggestion's
 * record): each key ProseMirror's modules set (`addToHistory`, `closeHistory`'s, `composition`,
 * `paste`, `pointer`, `uiEvent`) and what made it (`markSource`, the view's event) that `from` has, but those in `skip`. Returns `to`.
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

// What an undo history reads from a transaction: whether to record it, and the view's IME composition.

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
