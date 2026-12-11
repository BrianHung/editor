import { defineConfig } from "vitest/config";

const resolve = { conditions: ["@editor-components/source"] };

// `gc` for the tests that check what states let go of.
export default defineConfig({ resolve, ssr: { resolve }, test: { environment: "jsdom", poolOptions: { forks: { execArgv: ["--expose-gc"] } } } });
