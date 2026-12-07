import { existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const registry = fileURLToPath(new URL("./registry/", import.meta.url));
// The collaboration example's CRDTs, with their WebAssembly inlined, so the app needs no wasm loader.
const automerge = fileURLToPath(new URL("../../node_modules/@automerge/automerge/dist/mjs/entrypoints/fullfat_base64.js", import.meta.url));
const src = fileURLToPath(new URL("./src/", import.meta.url));

const pages = { main: "index.html", gallery: "gallery/index.html", examples: "examples/index.html" };
const examples = readdirSync(`${src}pages/examples`, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

/**
 * `/examples/<id>/` is one page, examples/index.html, which reads the id from the path: the dev
 * server serves it for every id, and the build writes a copy for each.
 */
const examplePages: Plugin = {
  name: "example-pages",
  enforce: "post",
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      if (req.url && /^\/examples\/[\w-]+\/(?:index\.html)?(?:[?#].*)?$/.test(req.url)) req.url = "/examples/index.html";
      next();
    });
  },
  generateBundle(_options, bundle) {
    const page = bundle["examples/index.html"];
    if (page?.type !== "asset") return;
    for (const id of examples) this.emitFile({ type: "asset", fileName: `examples/${id}/index.html`, source: page.source });
  },
};

/**
 * `@/components/ui/<name>` (a part) and `@/components/<name>` (a block) are the registry's file when
 * there is one, as it will be once installed, and the site's own otherwise. Looked up per import,
 * so a new registry file needs no restart.
 */
const components: Plugin = {
  name: "registry-components",
  enforce: "pre",
  resolveId(id, importer) {
    if (!id.startsWith("@/components/")) return;
    const rest = id.slice("@/components/".length);
    const part = /^(?:ui\/)?([\w-]+)$/.exec(rest)?.[1];
    if (part && existsSync(`${registry}${part}.tsx`)) return `${registry}${part}.tsx`;
    return this.resolve(`${src}components/${rest}`, importer, { skipSelf: true });
  },
};

// The packages' sources, not their builds, so the site shows every change at once.
export default defineConfig({
  plugins: [components, examplePages, react(), tailwindcss()],
  resolve: {
    conditions: ["@editor-components/source"],
    // The registry's files import each other as they will once installed: `@/components/ui/…`,
    // which the plugin above resolves.
    alias: [
      { find: /^loro-crdt$/, replacement: "loro-crdt/base64" },
      { find: /^@automerge\/automerge$/, replacement: automerge },
      { find: /^@\/registry\//, replacement: registry },
      { find: /^@\/(?!components\/)/, replacement: src },
    ],
  },
  build: { rollupOptions: { input: pages } },
  // Every page and the components the examples page loads by glob, which the scan can't read through:
  // a dependency it missed is found on a page's first visit, and optimizing it then reloads every open page.
  optimizeDeps: { entries: [...Object.values(pages), "src/**/*.tsx", "registry/**/*.tsx"] },
});
