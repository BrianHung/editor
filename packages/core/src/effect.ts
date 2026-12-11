import { PluginKey, type Transaction } from "prosemirror-state";
import type { Mappable } from "prosemirror-transform";

/**
 * A kind of typed value a transaction can carry to a plugin's state, as CodeMirror's
 * `StateEffectType`: opening a menu, an answer arriving, a comment removed. Make one with
 * `defineEffect<T>()`, add it to a transaction with `addEffects(tr, kind.of(value))`, and read it in
 * the plugin's `apply` with `effectOf(tr, kind)`.
 *
 * Positions in an effect are in the document the transaction makes, after its steps, as in
 * CodeMirror.
 */
export interface EffectType<T> {
  /** An effect of this kind with `value`. */
  of(value: T): Effect<T>;
}

/** One effect: a value of an `EffectType`, carried by a transaction. */
export interface Effect<T> {
  readonly type: EffectType<T>;
  readonly value: T;
  /**
   * This effect moved through `mapping`, for a transaction that now applies after other changes (one
   * `Editor.Root` rebases, or a command `sequence` adds steps after): the same effect when its kind has no
   * `map`, or undefined when the mapping deletes what it points at.
   */
  map(mapping: Mappable): Effect<T> | undefined;
  /** Whether this effect is of the given kind. */
  is<U>(type: EffectType<U>): this is Effect<U>;
}

/** Options for `defineEffect`. */
export interface EffectSpec<T> {
  /**
   * How a value of this kind moves when the document changes under it, for a value that holds
   * positions, as CodeMirror's `StateEffect.define({ map })`. Return undefined when what it points at
   * is gone, which drops the effect. Without it, the value is carried as it is.
   *
   * ```ts
   * const openMenu = defineEffect<number>({ map: (pos, mapping) => mapping.mapResult(pos).deleted ? undefined : mapping.map(pos) });
   * ```
   */
  map?: (value: T, mapping: Mappable) => T | undefined;
}

class StateEffect<T> implements Effect<T> {
  constructor(
    readonly type: EffectKind<T>,
    readonly value: T,
  ) {}

  map(mapping: Mappable): Effect<T> | undefined {
    const map = this.type.spec.map;
    if (!map) return this;
    const value = map(this.value, mapping);
    return value === undefined ? undefined : value === this.value ? this : new StateEffect(this.type, value);
  }

  is<U>(type: EffectType<U>): this is Effect<U> {
    const own: EffectType<unknown> = this.type;
    return own === type;
  }
}

class EffectKind<T> implements EffectType<T> {
  constructor(readonly spec: EffectSpec<T>) {}

  of(value: T): Effect<T> {
    return new StateEffect(this, value);
  }
}

/**
 * A new kind of effect: `const setDismissed = defineEffect<number | null>()`. Give one that holds
 * positions a `map`, so it stays on its text when it applies after other changes.
 */
export function defineEffect<T>(spec: EffectSpec<T> = {}): EffectType<T> {
  return new EffectKind(spec);
}

/** `effects`, each moved through `mapping`; those whose place is gone are left out. */
export function mapEffects(effects: readonly Effect<unknown>[], mapping: Mappable): Effect<unknown>[] {
  const mapped: Effect<unknown>[] = [];
  for (const effect of effects) {
    const moved = effect.map(mapping);
    if (moved) mapped.push(moved);
  }
  return mapped;
}

/** An effect of any kind; each is read back with its own type. */
type AnyEffect = Effect<unknown>;

const effectsKey = new PluginKey("effects");

/**
 * The effects a transaction carries, in the order they were added, as CodeMirror's `tr.effects`.
 * Read them all in order where one kind can follow another:
 * `for (const e of effectsIn(tr)) if (e.is(addComment)) …`.
 */
export const effectsIn = (tr: Transaction): readonly AnyEffect[] => tr.getMeta(effectsKey) ?? [];

/** Set the effects a transaction carries. Internal. */
export const setEffects = (tr: Transaction, effects: readonly AnyEffect[]): Transaction => (effects.length ? tr.setMeta(effectsKey, effects) : tr);

/** Add effects to a transaction, after any it carries. Returns the transaction. */
export function addEffects(tr: Transaction, ...effects: AnyEffect[]): Transaction {
  return setEffects(tr, [...effectsIn(tr), ...effects]);
}

/** The values of the effects of `type` a transaction carries, in order. */
export function effectsOf<T>(tr: Transaction, type: EffectType<T>): T[] {
  const values: T[] = [];
  for (const effect of effectsIn(tr)) if (isEffect(effect, type)) values.push(effect.value);
  return values;
}

/** The value of the last effect of `type` a transaction carries, or undefined when it carries none. */
export function effectOf<T>(tr: Transaction, type: EffectType<T>): T | undefined {
  let value: T | undefined;
  for (const effect of effectsIn(tr)) if (isEffect(effect, type)) value = effect.value;
  return value;
}

/** Whether a transaction carries an effect of `type`: for an effect whose value may be `undefined` or `null`. */
export const hasEffect = (tr: Transaction, type: EffectType<unknown>): boolean => effectsIn(tr).some((effect) => effect.type === type);

const isEffect = <T>(effect: AnyEffect, type: EffectType<T>): effect is Effect<T> => effect.is(type);
