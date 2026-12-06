import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createMDX } from "fumadocs-mdx/next";
import type { NextConfig } from "next";

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// editor-components, from the submodule: the registry's components, the examples the pages render,
// the gallery and its looks are read where they live, and the packages from source (the
// `@editor-components/source` export condition).
const demo = path("../../vendor/editor/apps/demo/");
const registry = `${demo}registry/`;
const ui = path("../../packages/docs-ui/src/ui/");
const src = path("./src/");

/**
 * `@/…` as the registry's files and the gallery's looks write it, once installed: `@/components/ui/<name>`
 * and `@/components/<name>` are the registry's file when there is one, else the docs' own part
 * (button, card, tooltip…, and `showcase`, the chrome the looks and the gallery are shown in);
 * `@/registry/`, `@/styles` and `@/pages/` (the examples, the looks and the gallery) are
 * editor-components' own; the rest is this site's `src/`.
 */
function alias(request: string): string | undefined {
  if (!request.startsWith("@/")) return;
  const rest = request.slice(2);
  const part = /^components\/(?:ui\/)?([\w-]+)$/.exec(rest)?.[1];
  if (part && existsSync(`${registry}${part}.tsx`)) return `${registry}${part}.tsx`;
  if (part && rest.startsWith("components/ui/")) return `${ui}${part}.tsx`;
  if (rest.startsWith("registry/")) return demo + rest;
  if (rest === "styles" || rest.startsWith("styles/") || rest.startsWith("pages/")) return `${demo}src/${rest}`;
  return src + rest;
}

const config: NextConfig = {
  output: "export",
  trailingSlash: true,
  // As the Vite site rendered: the editor's views mount once
  reactStrictMode: false,
  images: { unoptimized: true },
  transpilePackages: ["@brianhung/docs-ui", "@editor-components/*"],
  experimental: { externalDir: true },
  webpack(config, { webpack }) {
    config.resolve.conditionNames = ["@editor-components/source", ...(config.resolve.conditionNames ?? ["..."])];
    // The Collaboration page's Loro example: its WebAssembly inlined, so it needs no wasm loader, and
    // one instance for the example and loro-prosemirror. (Automerge picks its own inlined build.)
    config.resolve.alias = { ...config.resolve.alias, "loro-crdt$": "loro-crdt/base64" };
    config.plugins.push(
      new webpack.NormalModuleReplacementPlugin(/^@\//, (resource: { request: string }) => {
        const [request, query = ""] = resource.request.split("?");
        const to = alias(request!);
        if (to) resource.request = query ? `${to}?${query}` : to;
      }),
    );
    // …and as JavaScript, not CSS, when it is a stylesheet's text.
    const oneOf = config.module.rules.find((rule: { oneOf?: unknown[] }) => rule?.oneOf)?.oneOf;
    oneOf.unshift({ resourceQuery: /raw/, type: "javascript/auto" });
    config.module.rules.push(
      // `import source from "./demo.tsx?raw"`: a file's text, for View Code; first, so nothing compiles it.
      { resourceQuery: /raw/, enforce: "pre", use: [path("./loaders/raw.cjs")] },
      {
        test: /\.tsx$/,
        include: [path("./content/"), `${demo}src/pages/`],
        resourceQuery: { not: [/raw/] },
        enforce: "pre",
        use: [path("./loaders/use-client.cjs")],
      },
      { test: /server\.ts$/, include: [path("./.source/")], enforce: "pre", use: [path("./loaders/frontmatter-only.cjs")] },
      {
        test: /\.tsx?$/,
        include: [`${demo}src/styles/`],
        resourceQuery: { not: [/raw/] },
        enforce: "pre",
        use: [path("./loaders/glob.cjs")],
      },
    );
    return config;
  },
};

export default createMDX()(config);
