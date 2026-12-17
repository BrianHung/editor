import { PluginKey, type Transaction } from "prosemirror-state";
import type { Mappable } from "prosemirror-transform";

/** How an effect's value moves through a change: undefined when the change deletes it. */
export interface EffectSpec<T> {
  map?(value: T, mapping: Mappable): T | undefined;
}

/** A type of state effect, made with `Effect.define`. */
export class EffectType<T> {
  /** @internal */
  constructor(
    /** @internal */
    readonly spec: EffectSpec<T>,
  ) {}

  /** An effect of this type holding `value`. */
  of(value: T): Effect<T> {
    return new Effect(this, value);
  }
}

/** A value a transaction carries to the plugins that read it, as CodeMirror's `StateEffect`. */
export class Effect<T> {
  /** @internal */
  constructor(
    readonly type: EffectType<T>,
    readonly value: T,
  ) {}

  /** This effect mapped through `mapping`, or undefined when that deletes it. */
  map(mapping: Mappable): Effect<T> | undefined {
    const { spec } = this.type;
    const mapped = spec.map ? spec.map(this.value, mapping) : this.value;
    return mapped === undefined ? undefined : mapped === this.value ? this : new Effect(this.type, mapped);
  }

  /** Whether this effect is of the given type. */
  is<U>(type: EffectType<U>): this is Effect<U> {
    const own: unknown = this.type;
    return own === type;
  }

  /** Define a new effect type. Without `map`, values are kept as they are through changes. */
  static define<T = null>(spec: EffectSpec<T> = {}): EffectType<T> {
    return new EffectType(spec);
  }
}

/** `Effect.define`. */
export const defineEffect = <T = null>(spec: EffectSpec<T> = {}): EffectType<T> => Effect.define(spec);

/** `effects`, each mapped through `mapping`, without those it deletes. */
export function mapEffects(effects: readonly Effect<unknown>[], mapping: Mappable): Effect<unknown>[] {
  const result: Effect<unknown>[] = [];
  for (const effect of effects) {
    const mapped = effect.map(mapping);
    if (mapped) result.push(mapped);
  }
  return result;
}

const effectsKey = new PluginKey("effects");

/** The effects `tr` carries, in the order they were added. */
export function effectsIn(tr: Transaction): readonly Effect<unknown>[] {
  return tr.getMeta(effectsKey) ?? [];
}

/** The values of `tr`'s effects of `type`, in order. */
export function effectValues<T>(tr: Transaction, type: EffectType<T>): T[] {
  const values: T[] = [];
  for (const effect of effectsIn(tr)) if (effect.is(type)) values.push(effect.value);
  return values;
}

/** Replace the effects `tr` carries. */
export const setEffects = (tr: Transaction, effects: readonly Effect<unknown>[]): Transaction => tr.setMeta(effectsKey, effects.length ? effects : undefined);

/** Add effects to `tr`, after those it carries. Returns `tr`. */
export function addEffects(tr: Transaction, ...effects: Effect<unknown>[]): Transaction {
  return setEffects(tr, [...effectsIn(tr), ...effects]);
}
