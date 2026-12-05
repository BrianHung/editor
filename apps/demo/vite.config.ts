import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { markdownDocs } from "./plugins/markdown-docs";
import { mdx } from "./plugins/mdx";
import { entries as pages, site } from "./plugins/site";

const registry = fileURLToPath(new URL("./registry/", import.meta.url));
const src = fileURLToPath(new URL("./src/", import.meta.url));

/**
 * `@/components/ui/<name>` (a part) and `@/components/<name>` (a block) are the registry's file when
 * there is one, as it will be once installed, and the site's own otherwise. Looked up per import,
 * so a new registry file needs no restart.
 */
const components: Plugin = {
  name: "registry-components",
  enforce: "pre",
  resolveId(id) {
    const found = /^@\/components\/((?:ui\/)?)([\w-]+)$/.exec(id);
    if (!found) return;
    const [, ui, name] = found;
    return existsSync(`${registry}${name}.tsx`) ? `${registry}${name}.tsx` : this.resolve(`${src}components/${ui}${name}`);
  },
};

// The packages' sources, not their builds, so the site shows every change at once.
export default defineConfig({
  plugins: [components, mdx(), react(), tailwindcss(), markdownDocs(), site()],
  resolve: {
    conditions: ["@editor-components/source"],
    // The registry's files import each other as they will once installed: `@/components/ui/…`.
    alias: [
      { find: /^@\/registry\//, replacement: registry },
      { find: /^@\/(?!components\/)/, replacement: src },
      { find: /^@\/components\//, replacement: `${src}components/` },
    ],
  },
  build: { rollupOptions: { input: pages } },
  optimizeDeps: { entries: Object.values(pages) },
});
