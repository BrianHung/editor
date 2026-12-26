// What every workspace's Vitest runs with: the packages resolved to their sources (the
// `@editor-components/source` condition, as TypeScript and the demo resolve them), and a time limit
// that only catches a hang. A test's own time is no measure of it: run beside a build or another
// checkout's tests, a test of a second takes ten, and a limit near its time fails it there. A test
// of how much work something does counts the work (code-highlights' perf test counts redraws), and
// a fuzz or property test runs a fixed number of seeds, never for as long as a budget allows.
import { defineConfig, mergeConfig, type ViteUserConfig } from "vitest/config";

const resolve = { conditions: ["@editor-components/source"] };

/** A workspace's configuration: `own` over the shared one. */
export const sharedConfig = (own: ViteUserConfig = {}) =>
  mergeConfig(defineConfig({ resolve, ssr: { resolve }, test: { testTimeout: 60_000, hookTimeout: 60_000 } }), own);
