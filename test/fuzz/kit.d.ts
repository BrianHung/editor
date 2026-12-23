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
export declare function random(seed: number): () => number;
/** `n` numbers in [0, 1) from `next`. */
export declare const numbers: (next: () => number, n?: number) => number[];
/** The fewest of `actions` that still fail (ddmin over the list), and that failure. */
export declare function shrink(execute: (actions: Action[]) => unknown, actions: Action[], failure: unknown, budget?: number): Promise<{
    actions: Action[];
    failure: unknown;
}>;
/** The seeds to run: `SEED` alone, else `FUZZ_RUNS` of them (`runs` in CI) from `FUZZ_FROM` (1). */
export declare function seedsOf(runs: number): number[];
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
export declare function fuzz(name: string, { runs, generate, execute, timeout }: FuzzOptions): void;
/** One of `items`, by a number in [0, 1). */
export declare const pick: <T>(items: readonly T[], at?: number) => T | undefined;
