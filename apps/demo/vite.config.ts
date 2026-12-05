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
  plugins: [components, mdx(), react(), tailwindcss(), markdownDocs(), site()],
  resolve: {
    conditions: ["@editor-components/source"],
    // The registry's files import each other as they will once installed: `@/components/ui/…`,
    // which the plugin above resolves.
    alias: [
      { find: /^@\/registry\//, replacement: registry },
      { find: /^@\/(?!components\/)/, replacement: src },
    ],
  },
  build: { rollupOptions: { input: pages } },
  optimizeDeps: { entries: Object.values(pages) },
});
