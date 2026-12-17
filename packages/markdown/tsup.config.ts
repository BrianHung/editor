import { defineConfig } from "tsup";

// One build, so the facet both entries use is one shared chunk.
export default defineConfig([{ entry: ["src/index.ts", "src/rules.ts"], format: ["esm"], dts: true, sourcemap: true, splitting: true }]);
