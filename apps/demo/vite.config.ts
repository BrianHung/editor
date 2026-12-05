import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { markdownDocs } from "./plugins/markdown-docs";
import { mdx } from "./plugins/mdx";
import { entries as pages, site } from "./plugins/site";

const registry = fileURLToPath(new URL("./registry/", import.meta.url));
/** The registry's components, which `@/components/ui/<name>` means here, as it will once installed. */
const items = readdirSync(registry)
  .filter((file) => file.endsWith(".tsx"))
  .map((file) => file.slice(0, -4));

// The packages' sources, not their builds, so the site shows every change at once.
export default defineConfig({
  plugins: [mdx(), react(), tailwindcss(), markdownDocs(), site()],
  resolve: {
    conditions: ["@editor-components/source"],
    // The registry's files import each other as they will once installed: `@/components/ui/…`.
    alias: [
      { find: /^@\/registry\//, replacement: registry },
      {
        find: new RegExp(`^@/components/ui/(${items.join("|")})$`),
        replacement: `${registry}$1.tsx`,
      },
      { find: /^@\//, replacement: `${fileURLToPath(new URL("./src", import.meta.url))}/` },
    ],
  },
  build: { rollupOptions: { input: pages } },
  optimizeDeps: { entries: Object.values(pages) },
});
