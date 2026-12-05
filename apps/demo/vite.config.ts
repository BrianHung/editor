import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { markdownDocs } from "./plugins/markdown-docs";
import { mdx } from "./plugins/mdx";
import { entries as pages, site } from "./plugins/site";

const registry = fileURLToPath(new URL("./registry/", import.meta.url));

// The packages' sources, not their builds, so the site shows every change at once.
export default defineConfig({
  plugins: [mdx(), react(), tailwindcss(), markdownDocs(), site()],
  resolve: {
    conditions: ["@editor-components/source"],
    // The registry's files import each other as they will once installed: `@/components/ui/…`.
    alias: [
      { find: /^@\/registry\//, replacement: registry },
      {
        find: /^@\/components\/ui\/(page-editor|slash-menu|formatting-toolbar|mention-menu|emoji-menu|emoji-picker|message-composer|math-editor|find-bar|suggestion-popover|code-language-menu|table-controls|link-popover)$/,
        replacement: `${registry}$1.tsx`,
      },
      { find: /^@\//, replacement: `${fileURLToPath(new URL("./src", import.meta.url))}/` },
    ],
  },
  build: { rollupOptions: { input: pages } },
  optimizeDeps: { entries: Object.values(pages) },
});
