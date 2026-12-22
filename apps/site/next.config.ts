import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { docsConfig } from "@brianhung/docs-ui/next";
import { createMDX } from "fumadocs-mdx/next";

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// editor-components, from this workspace: the registry's components, the examples the pages render,
// the gallery and its looks are read where they live in apps/demo, and the packages from source (the
// `@editor-components/source` export condition).
const demo = path("../demo/");
const registry = `${demo}registry/`;
// docs-ui's parts (`@brianhung/docs-ui/ui/*`), for the `@/components/ui/<name>` the registry doesn't have
const ui = `${dirname(createRequire(import.meta.url).resolve("@brianhung/docs-ui/ui/button"))}/`;
const src = path("./src/");
// The parts the editor anchors, which forward `anchor` as the Installation page asks: the demo's, never docs-ui's.
const anchored = new Set(["dropdown-menu", "popover", "tooltip"]);

/**
 * `@/…` as the registry's files and the gallery's looks write it, once installed: `@/components/ui/<name>`,
 * `@/components/<name>` and `@/lib/<name>` are the registry's file when there is one, else the docs' own part
 * (button, card, tooltip…, and `showcase`, the chrome the looks and the gallery are shown in), else the
 * shadcn part the registry builds on, as the demo has it (popover, input…), which the parts the editor
 * anchors (dropdown-menu, popover, tooltip) always are;
 * `@/registry/`, `@/styles` and `@/pages/` (the examples, the looks and the gallery) are
 * editor-components' own; the rest, `@/lib/utils` included, is this site's `src/`.
 */
function alias(request: string): string | undefined {
  const rest = request.slice(2);
  const part = /^(?:components\/(?:ui\/)?|lib\/)([\w-]+)$/.exec(rest)?.[1];
  const file = part && [`${registry}${part}.tsx`, `${registry}${part}.ts`].find((f) => existsSync(f));
  if (file) return file;
  if (part && rest.startsWith("components/ui/"))
    return existsSync(`${ui}${part}.tsx`) && !anchored.has(part) ? `${ui}${part}.tsx` : `${demo}src/components/ui/${part}.tsx`;
  if (rest.startsWith("registry/")) return demo + rest;
  if (rest === "styles" || rest.startsWith("styles/") || rest.startsWith("pages/")) return `${demo}src/${rest}`;
  return src + rest;
}

export default createMDX()(
  docsConfig(import.meta.url, {
    alias,
    condition: "@editor-components/source",
    transpile: ["@editor-components/*"],
    client: [`${demo}src/pages/`],
    glob: [`${demo}src/styles/`],
    webpack(config) {
      // The Collaboration page's Loro example: its WebAssembly inlined, so it needs no wasm loader, and
      // one instance for the example and loro-prosemirror. (Automerge picks its own inlined build.)
      config.resolve.alias = { ...config.resolve.alias, "loro-crdt$": "loro-crdt/base64" };
      return config;
    },
  }),
);
