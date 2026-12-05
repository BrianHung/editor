import { defineConfig } from "vitest/config";

const resolve = { conditions: ["@brianhung/editor-source"] };

export default defineConfig({ resolve, ssr: { resolve }, test: { environment: "jsdom" } });
