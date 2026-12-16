import type { Compartment, Extension } from "@editor-components/core";

/**
 * What each compartment is asked to hold where it isn't what the tree gives it (`useCompartment`),
 * latest last: when the latest asker goes, the one before it holds it again. `Editor.Root` and
 * `Editor.Provider` keep the same stack.
 */
export type Asks = ReadonlyMap<Compartment, readonly Extension[]>;

export const noAsks: Asks = new Map();

/** `asks` with `extension` asked of `compartment`, latest. */
export const withAsk = (asks: Asks, compartment: Compartment, extension: Extension): Asks =>
  new Map(asks).set(compartment, [...(asks.get(compartment) ?? []), extension]);

/** `asks` without the latest ask of `extension` of `compartment`; the same map when there is none. */
export function withoutAsk(asks: Asks, compartment: Compartment, extension: Extension): Asks {
  const list = asks.get(compartment) ?? [];
  const at = list.lastIndexOf(extension);
  if (at < 0) return asks;
  const next = new Map(asks);
  if (list.length > 1) next.set(compartment, [...list.slice(0, at), ...list.slice(at + 1)]);
  else next.delete(compartment);
  return next;
}

/** What `compartment` is asked to hold now, if anything. */
export const latestAsk = (asks: Asks, compartment: Compartment): Extension | undefined => asks.get(compartment)?.at(-1);
