import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defaultClientConditions, defineConfig, type Plugin } from "vite";

const registry = fileURLToPath(new URL("./registry/", import.meta.url));
// The collaboration example's CRDTs, with their WebAssembly inlined, so the app needs no wasm loader.
// Automerge's export map gives a browser bundler the entry that loads a .wasm file; its plain
// `import` entry is the one with the WebAssembly inlined. The alias takes that entry from the
// package's own map, wherever Node resolves the package to.
const automerge = (() => {
  // The map doesn't export package.json: find the package's own above the entry Node resolves.
  const name = "@automerge/automerge";
  const manifest = (dir: string): { name?: string; exports: { ".": { import: string } } } | null =>
    existsSync(join(dir, "package.json")) ? JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) : null;
  for (let dir = dirname(createRequire(import.meta.url).resolve(name)); dir !== dirname(dir); dir = dirname(dir)) {
    const found = manifest(dir);
    if (found?.name === name) return join(dir, found.exports["."].import);
  }
  throw new Error(`${name}'s package.json not found above its entry.`);
})();
const src = fileURLToPath(new URL("./src/", import.meta.url));

const pages = { main: "index.html", gallery: "gallery/index.html", all: "all/index.html", examples: "examples/index.html" };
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
    // Each copy titled for its example, as the page titles itself once it runs (examples/main.tsx).
    const html = String(page.source);
    for (const id of examples)
      this.emitFile({
        type: "asset",
        fileName: `examples/${id}/index.html`,
        source: html.replace(/<title>[^<]*<\/title>/, `<title>${id} - Editor Components</title>`),
      });
  },
};

/**
 * `@/components/ui/<name>` (a part), `@/components/<name>` (a block) and `@/lib/<name>` (a library) are
 * the registry's file when there is one, as it will be once installed, and the site's own otherwise.
 * Looked up per import, so a new registry file needs no restart.
 */
const components: Plugin = {
  name: "registry-components",
  enforce: "pre",
  resolveId(id, importer) {
    const [, folder, rest] = /^@\/(components|lib)\/(.+)$/.exec(id) ?? [];
    if (!folder || !rest) return;
    const part = /^(?:ui\/)?([\w-]+)$/.exec(rest)?.[1];
    const file = part && [`${registry}${part}.tsx`, `${registry}${part}.ts`].find((path) => existsSync(path));
    if (file) return file;
    return this.resolve(`${src}${folder}/${rest}`, importer, { skipSelf: true });
  },
};

// The packages' sources, not their builds, so the site shows every change at once.
export default defineConfig({
  plugins: [components, examplePages, react(), tailwindcss()],
  resolve: {
    // Vite's own still apply after ours, so a package's `browser` entry is the one a page loads.
    conditions: ["@editor-components/source", ...defaultClientConditions],
    // The registry's files import each other as they will once installed: `@/components/ui/…`,
    // which the plugin above resolves.
    alias: [
      { find: /^loro-crdt$/, replacement: "loro-crdt/base64" },
      { find: /^@automerge\/automerge$/, replacement: automerge },
      { find: /^@\/registry\//, replacement: registry },
      { find: /^@\/(?!components\/|lib\/)/, replacement: src },
    ],
  },
  build: { rollupOptions: { input: pages } },
  // Every page and the components the examples page loads by glob, which the scan can't read through:
  // a dependency it missed is found on a page's first visit, and optimizing it then reloads every open page.
  optimizeDeps: { entries: [...Object.values(pages), "src/**/*.tsx", "registry/**/*.tsx"] },
});
