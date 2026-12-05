import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// The packages' sources, not their builds, so the demo shows every change at once.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    conditions: ["@editor-components/source"],
    // The registry's files import each other as they will once installed: `@/components/ui/…`.
    alias: [
      { find: /^@\/components\/ui\//, replacement: `${fileURLToPath(new URL("./registry", import.meta.url))}/` },
      { find: /^@\//, replacement: `${fileURLToPath(new URL("./src", import.meta.url))}/` },
    ],
  },
});
