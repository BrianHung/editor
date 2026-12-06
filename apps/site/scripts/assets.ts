// Writes public/ before `next dev` and `next build`: editor-components' static files (the shadcn
// registry at /r/, the favicon, the demos' images), copied from the submodule so they have one
// source, and the site as text: every page as Markdown (/docs/<id>.md…), llms.txt, robots.txt and
// sitemap.xml. Text files rather than route handlers, so /docs/<id>.md can sit beside /docs/<id>/.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, posix } from "node:path";
import { fileURLToPath } from "node:url";
import { mdxToMarkdown, type MarkdownRules } from "@brianhung/docs-ui/markdown";
import * as api from "../src/docs/api.ts";

const SITE = "https://editor-components.brianhung.me";
const NAME = "Editor Components";
const REPO = "https://github.com/BrianHung/editor";

const root = fileURLToPath(new URL("..", import.meta.url));
const demo = join(root, "../../vendor/editor/apps/demo");
const content = join(root, "content");
const out = join(root, "public");

if (!existsSync(join(demo, "public"))) throw new Error("vendor/editor is empty: run `git submodule update --init`");
rmSync(out, { recursive: true, force: true });
cpSync(join(demo, "public"), out, { recursive: true });

// --- Pages, in the sidebar's order (content/meta.json) ---

type Page = { title: string; description: string; body: string };
type Link = { id: string; title: string; href: string };

const read = (path: string) => readFileSync(path, "utf8");
const meta: string[] = JSON.parse(read(join(content, "meta.json"))).pages;

const rules: MarkdownRules = {
  site: SITE,
  tables: api as unknown as MarkdownRules["tables"],
  // `@/registry/x.tsx` is editor-components' registry and `@/pages/examples/<id>/x.tsx` its example;
  // anything else is beside the page
  resolve: (dir, path) =>
    path.startsWith("@/registry/") ? join(demo, path.slice(2)) : path.startsWith("@/pages/") ? join(demo, "src", path.slice(2)) : posix.join(dir, path),
  blocks: { ComponentLinks: () => docIndex(group("Components")), ComponentGrid: () => docIndex(group("Components")) },
};

function page(path: string): Page {
  const dir = join(content, path);
  const source = read(join(dir, "index.mdx"));
  const [, yaml = "", rest = source] = source.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/) ?? [];
  const fm = Object.fromEntries(yaml.split("\n").map((line) => line.split(/:\s*(.*)/s).slice(0, 2)));
  return { title: fm.title ?? path, description: fm.description ?? "", body: mdxToMarkdown(dir, rest, rules) };
}

function group(label: string): Link[] {
  const start = meta.indexOf(`---${label}---`);
  const links: Link[] = [];
  for (const item of meta.slice(start + 1)) {
    if (item.startsWith("---")) break;
    if (item.startsWith("[")) continue;
    links.push({ id: posix.basename(item), title: frontmatter(item).title, href: `/${item}/` });
  }
  return links;
}

function frontmatter(path: string) {
  const yaml = read(join(content, path, "index.mdx")).match(/^---\n([\s\S]*?)\n---\n/)?.[1] ?? "";
  const fm = Object.fromEntries(yaml.split("\n").map((line) => line.split(/:\s*(.*)/s).slice(0, 2)));
  return { title: fm.title ?? path, description: fm.description ?? "" };
}

const docIndex = (links: Link[]) =>
  links
    .filter((l) => l.href.startsWith("/docs/"))
    .map((l) => `- [${l.title}](${SITE}/docs/${l.id}.md): ${frontmatter(`docs/${l.id}`).description}`)
    .join("\n");

const document = (p: Page, url: string) => `# ${p.title}\n\n${p.description}\n\n${url}\n\n${p.body}\n`;

// In the sidebar's order
const DOCS = meta.filter((item) => item.startsWith("docs/")).map((item) => posix.basename(item));
const EXAMPLES = group("Examples");
const examples = (link: (id: string) => string) =>
  EXAMPLES.map((e) => `- [${e.title}](${link(e.id)}): ${frontmatter(`examples/${e.id}`).description}`).join("\n");

const home = page(".");

// The pages, for the sitemap: the home page, the gallery, the examples' index, each example and doc
const PAGES = ["/", "/gallery/", "/examples/", ...EXAMPLES.map((e) => e.href), ...DOCS.map((id) => `/docs/${id}/`)];

const files: Record<string, string> = {
  "docs.md": document(home, `Live docs: ${SITE}/`),
  "examples.md": `# Examples\n\nRecipes and integrations to copy into your app.\n\n${examples((id) => `${SITE}/examples/${id}.md`)}\n`,
  ...Object.fromEntries(EXAMPLES.map((e) => [`examples/${e.id}.md`, document(page(`examples/${e.id}`), `Live example: ${SITE}/examples/${e.id}/`)])),
  ...Object.fromEntries(DOCS.map((id) => [`docs/${id}.md`, document(page(`docs/${id}`), `Live docs: ${SITE}/docs/${id}/`)])),
  "llms.txt": `# ${NAME}

> ${home.description.replace(/\.$/, "")} (@editor-components/react).

## Quick start

\`npm i @editor-components/react @editor-components/core @editor-components/extensions\`

\`\`\`tsx
"use client";

import { defineBasicExtension } from "@editor-components/extensions";
import { Editor } from "@editor-components/react";

const extension = defineBasicExtension();

export default function Page() {
  return (
    <Editor.Root extension={extension} defaultContent="<p>Hello</p>">
      <Editor.Content />
    </Editor.Root>
  );
}
\`\`\`

## Docs

- [${NAME}](${SITE}/docs.md): an overview: getting started, the components, and the packages.
${docIndex(group("Sections"))}

## Components

${docIndex(group("Components"))}
- [Registry index](${SITE}/r/registry.json): every shadcn/ui item; add one with \`npx shadcn@latest add ${SITE}/r/<item>.json\`.

## Examples

- [Examples](${SITE}/examples.md): index of the recipes.
${examples((id) => `${SITE}/examples/${id}.md`)}
- [Source](${REPO}): the packages and this site.
`,
  "robots.txt": `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`,
  "sitemap.xml": `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${PAGES.map((p) => `  <url><loc>${SITE}${p}</loc></url>`).join("\n")}\n</urlset>\n`,
};

for (const [name, text] of Object.entries(files)) {
  mkdirSync(dirname(join(out, name)), { recursive: true });
  writeFileSync(join(out, name), text);
}
console.log(`public/: ${Object.keys(files).length} text files, and editor-components' registry`);
