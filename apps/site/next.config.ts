import { docsConfig } from "@brianhung/docs-ui/next";
import { createMDX } from "fumadocs-mdx/next";
import { alias, demo } from "./alias.ts";

export default createMDX()(
  docsConfig(import.meta.url, {
    alias,
    condition: "@editor-components/source",
    transpile: ["@editor-components/*"],
    client: [`${demo}src/pages/`],
    glob: [`${demo}src/styles/`],
    webpack(config) {
      // The Collaboration page's Loro example: its WebAssembly inlined, so it needs no wasm loader, and
      // one instance for the example and loro-prosemirror. (The Automerge example inlines its own.)
      config.resolve.alias = { ...config.resolve.alias, "loro-crdt$": "loro-crdt/base64" };
      return config;
    },
  }),
);
