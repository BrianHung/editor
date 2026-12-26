import { defineConfig } from "tsup";

export default defineConfig([
  // `#server-dom` stays an import, resolved by package.json's conditions: a browser build never loads linkedom.
  { entry: ["src/index.ts", "src/binding.ts", "src/serialize.ts"], format: ["esm"], dts: true, sourcemap: true, external: ["#server-dom"] },
  { entry: ["src/server-dom.ts", "src/server-dom.browser.ts"], format: ["esm"], dts: true, sourcemap: true },
]);
