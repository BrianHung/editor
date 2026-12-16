import { test } from "vitest";

/**
 * A seeded property test: each run makes a list of actions from its seed, and the property executes
 * them, throwing at the first broken invariant. A failure is shrunk to the fewest actions that still
 * fail, and reported with its seed (`SEED=<n>` runs it alone) and those actions, which a regression
 * test can execute as they are.
 *
 * Actions carry no positions, only numbers in [0, 1) that the property reads against the document
 * as it is then, so any sublist of a run's actions is a run too: that is what lets it shrink.
 */
export interface Action {
  kind: string;
  at: number[];
}

/** A seeded random number in [0, 1): mulberry32. */
export function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** `n` numbers in [0, 1) from `next`. */
export const numbers = (next: () => number, n = 3) => Array.from({ length: n }, next);

/**
 * The first failure executing `actions`, or null. Then the timers the run's editors set go off,
 * as they would between a person's edits: run back to back, each would hold its editor until the
 * test ends, and thousands of runs would run out of memory.
 */
async function failureOf(execute: (actions: Action[]) => unknown, actions: Action[]): Promise<unknown> {
  try {
    await execute(actions);
    return null;
  } catch (error) {
    return error ?? new Error("threw nothing");
  } finally {
    await new Promise((resolve) => setTimeout(resolve));
  }
}

/** The fewest of `actions` that still fail (ddmin over the list), and that failure. */
export async function shrink(execute: (actions: Action[]) => unknown, actions: Action[], failure: unknown, budget = 2000) {
  let n = 2;
  let tries = 0;
  while (actions.length >= 2 && tries < budget) {
    const chunk = Math.ceil(actions.length / n);
    let smaller = false;
    for (let start = 0; start < actions.length && tries < budget; start += chunk) {
      const rest = [...actions.slice(0, start), ...actions.slice(start + chunk)];
      tries++;
      const failed = await failureOf(execute, rest);
      if (failed) {
        actions = rest;
        failure = failed;
        n = Math.max(n - 1, 2);
        smaller = true;
        break;
      }
    }
    if (!smaller) {
      if (n >= actions.length) break;
      n = Math.min(n * 2, actions.length);
    }
  }
  return { actions, failure };
}

const env = typeof process === "undefined" ? {} : process.env;

/** The seeds to run: `SEED` alone, else `FUZZ_RUNS` of them (`runs` in CI) from `FUZZ_FROM` (1). */
export function seedsOf(runs: number): number[] {
  if (env.SEED) return [Number(env.SEED)];
  const count = env.FUZZ_RUNS ? Number(env.FUZZ_RUNS) : runs;
  const from = env.FUZZ_FROM ? Number(env.FUZZ_FROM) : 1;
  return Array.from({ length: count }, (_, i) => from + i);
}

export interface FuzzOptions {
  /** Seeds run in CI; `FUZZ_RUNS` overrides. */
  runs: number;
  /** The actions a seed makes. */
  generate: (seed: number) => Action[];
  /** Executes the actions, throwing at the first broken invariant. */
  execute: (actions: Action[]) => unknown;
  /** How long the test may take, in ms. */
  timeout?: number;
}

/** A Vitest test that runs the property over every seed, shrinking the first failure. */
export function fuzz(name: string, { runs, generate, execute, timeout = 60_000 }: FuzzOptions) {
  test(
    name,
    async () => {
      const failures: string[] = [];
      for (const seed of seedsOf(runs)) {
        const actions = generate(seed);
        const failure = await failureOf(execute, actions);
        if (!failure) continue;
        const shrunk = await shrink(execute, actions, failure);
        const message = shrunk.failure instanceof Error ? shrunk.failure.message : String(shrunk.failure);
        failures.push(
          `${name}: SEED=${seed} fails after ${shrunk.actions.length} of its ${actions.length} actions:\n${JSON.stringify(shrunk.actions)}\n${message}`,
        );
        // FUZZ_SURVEY=1 goes on to the other seeds, to see every bug at once.
        if (!env.FUZZ_SURVEY) break;
      }
      if (failures.length) throw new Error(failures.join("\n\n"));
    },
    env.FUZZ_RUNS || env.SEED ? 24 * 3600_000 : timeout,
  );
}

/** One of `items`, by a number in [0, 1). */
export const pick = <T>(items: readonly T[], at = 0): T | undefined => items[Math.floor(at * items.length)];
