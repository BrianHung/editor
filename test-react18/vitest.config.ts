import { fileURLToPath } from "node:url";
import { defineConfig, mergeConfig } from "vitest/config";
import repo from "../test/vitest.config";

// React 18 for what Vite loads (our sources); `react18.setup.ts` does the same for what Node loads (the libraries).
const modules = fileURLToPath(new URL("./node_modules/", import.meta.url));

export default mergeConfig(
  repo,
  defineConfig({
    resolve: {
      alias: [
        { find: /^react-dom(\/.*)?$/, replacement: `${modules}react-dom$1` },
        { find: /^react(\/.*)?$/, replacement: `${modules}react$1` },
      ],
    },
    test: { setupFiles: ["./react18.setup.ts"] },
  }),
);
