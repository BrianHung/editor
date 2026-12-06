import { defineConfig } from "tsup";

export default defineConfig({ entry: ["src/index.ts", "src/languages.ts"], format: ["esm"], dts: true, sourcemap: true, clean: true });
