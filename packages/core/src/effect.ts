import { PluginKey, type Transaction } from "prosemirror-state";

/**
 * A kind of typed value a transaction can carry to a plugin's state, as CodeMirror's
 * `StateEffectType`: opening a menu, an answer arriving, a comment removed. Make one with
 * `defineEffect<T>()`, add it to a transaction with `addEffects(tr, kind.of(value))`, and read it in
 * the plugin's `apply` with `effectOf(tr, kind)`.
 */
export interface EffectType<T> {
  /** An effect of this kind with `value`. */
  of(value: T): Effect<T>;
}

/** One effect: a value of an `EffectType`, carried by a transaction. */
export interface Effect<T> {
  readonly type: EffectType<T>;
  readonly value: T;
}

/** A new kind of effect: `const setDismissed = defineEffect<number | null>()`. */
export function defineEffect<T>(): EffectType<T> {
  const type: EffectType<T> = { of: (value) => ({ type, value }) };
  return type;
}

/** An effect of any kind; each is read back with its own type. */
type AnyEffect = Effect<unknown>;

const effectsKey = new PluginKey("effects");

/** The effects a transaction carries, in the order they were added. Internal: `sequence` carries them over. */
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

const isEffect = <T>(effect: AnyEffect, type: EffectType<T>): effect is Effect<T> => effect.type === type;
