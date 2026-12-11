import { defineConfig } from "tsup";

export default defineConfig({ entry: ["src/index.ts", "src/binding.ts"], format: ["esm"], dts: true, sourcemap: true });
