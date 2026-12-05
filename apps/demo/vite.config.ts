import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// The packages' sources, not their builds, so the demo shows every change at once.
export default defineConfig({ plugins: [react()], resolve: { conditions: ["@editor-components/source"] } });
