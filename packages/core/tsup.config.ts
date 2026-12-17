import { defineConfig } from "tsup";

export default defineConfig({ entry: ["src/index.ts", "src/binding.ts", "src/internal.ts"], format: ["esm"], dts: true, sourcemap: true });
