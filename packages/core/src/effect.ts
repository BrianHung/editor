import { PluginKey, type Transaction } from "prosemirror-state";
import type { Mappable } from "prosemirror-transform";

/**
 * A type of value a transaction carries to a plugin's state: CodeMirror's `StateEffectType`.
 * Positions in an effect are in the document the transaction makes.
 */
export interface EffectType<T> {
  /** An effect of this kind with `value`. */
  of(value: T): Effect<T>;
}

/** A kind of effect that sets one value, the last of a transaction's winning: `defineEffect({ set: true })`, read with `effectOf`. */
export interface SetEffectType<T> extends EffectType<T> {
  readonly set: true;
}

/** One effect: a value of an `EffectType`, carried by a transaction. */
export interface Effect<T> {
  readonly type: EffectType<T>;
  readonly value: T;
  /** This effect mapped through `mapping`, or undefined when what it points at is gone. */
  map(mapping: Mappable): Effect<T> | undefined;
  /** Whether this effect is of the given kind. */
  is<U>(type: EffectType<U>): this is Effect<U>;
}

/** Options for `defineEffect`. */
export interface EffectSpec<T> {
  /**
   * How a value moves through a mapping, returning undefined when what it points at is gone: CodeMirror's
   * `StateEffect.define({ map })`. Without it, the value is carried as it is.
   */
  map?: (value: T, mapping: Mappable) => T | undefined;
  /** Each effect sets the whole value, so a transaction's last is all that counts (`effectOf`). */
  set?: boolean;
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
  readonly set: boolean;

  constructor(readonly spec: EffectSpec<T>) {
    this.set = !!spec.set;
  }

  of(value: T): Effect<T> {
    return new StateEffect(this, value);
  }
}

/** Define an effect type: `const setDismissed = defineEffect<number | null>()`. */
export function defineEffect<T>(spec: EffectSpec<T> & { set: true }): SetEffectType<T>;
export function defineEffect<T>(spec?: EffectSpec<T>): EffectType<T>;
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

/** The effects a transaction carries, in the order they were added: CodeMirror's `tr.effects`. */
export const effectsIn = (tr: Transaction): readonly AnyEffect[] => tr.getMeta(effectsKey) ?? [];

/** Set the effects a transaction carries. Internal. */
export const setEffects = (tr: Transaction, effects: readonly AnyEffect[]): Transaction => tr.setMeta(effectsKey, effects.length ? effects : undefined);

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

/**
 * The value of the last effect of `type` a transaction carries, or undefined when it carries none:
 * only for a kind declared `set`, as an effect that adds to or changes part of a value is read in
 * order with `effectsIn`.
 */
export function effectOf<T>(tr: Transaction, type: SetEffectType<T>): T | undefined {
  let value: T | undefined;
  for (const effect of effectsIn(tr)) if (isEffect(effect, type)) value = effect.value;
  return value;
}

/** Whether a transaction carries an effect of `type`. */
export const hasEffect = (tr: Transaction, type: EffectType<unknown>): boolean => effectsIn(tr).some((effect) => effect.type === type);

const isEffect = <T>(effect: AnyEffect, type: EffectType<T>): effect is Effect<T> => effect.is(type);
