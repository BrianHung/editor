import { defineConfig } from "vitest/config";

const resolve = { conditions: ["@editor-components/source"] };

export default defineConfig({ resolve, ssr: { resolve }, test: { environment: "jsdom", setupFiles: ["./test/setup.ts"] } });
