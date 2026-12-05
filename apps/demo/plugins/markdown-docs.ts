import { readFileSync } from "node:fs";
import { posix } from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";
import * as api from "../src/docs/api";
import type { PropRow } from "../src/components/site/docs";
import { COMPONENTS, DOC_IDS, SECTIONS } from "../src/lib/docs";
import { EXAMPLES } from "../src/lib/examples";
import { NAME, PAGES, pageUrl, REPO, SITE } from "./site";

const NAMES = EXAMPLES.map((e) => e.id);
const tables = api as unknown as Record<string, PropRow[] | string[][]>;

const read = (path: string) => readFileSync(fileURLToPath(new URL(`../${path}`, import.meta.url)), "utf8");

const sourcePath = (dir: string, path: string) =>
  path.startsWith("@/registry/") ? path.slice(2) : path.startsWith("@/") ? `src/${path.slice(2)}` : posix.join(dir, path);

const cell = (text = "") => text.replace(/\|/g, "\\|").replace(/\n/g, " ");
const table = (head: string[], rows: string[][]) => [head, head.map(() => "---"), ...rows].map((r) => `| ${r.map(cell).join(" | ")} |`).join("\n");
const code = (text: string) => `\`${text}\``;

// Descriptions and defaults are Markdown already: they write their code in backticks
const propsTable = (rows: PropRow[]) =>
  table(
    ["Prop", "Type", "Default", "Description"],
    rows.map((r) => [code(r.name), code(r.type), r.default ?? "", r.description ?? ""]),
  );

// MDX components become Markdown: tables from docs/api, code from ?raw imports, and layout wrappers dropped
function toMarkdown(dir: string, mdx: string) {
  const files = Object.fromEntries([...mdx.matchAll(/^import (\w+) from "((?:\.|@\/)[^"]+)\?raw";$/gm)].map(([, id, path]) => [id!, sourcePath(dir, path!)]));
  let fenced = false;
  let step = 0;
  return mdx
    .split("\n")
    .flatMap((line) => {
      if (line.startsWith("```")) fenced = !fenced;
      if (fenced || line.startsWith("```")) return [line];
      const trimmed = line.trim();
      let m: RegExpMatchArray | null;
      if ((m = trimmed.match(/^<Code title="([^"]*)"(?: label="[^"]*")? code=\{(\w+)\} \/>$/)) && files[m[2]!])
        return [`\`\`\`${posix.extname(files[m[2]!]!).slice(1)} title="${m[1]}"`, read(files[m[2]!]!).trim(), "```"];
      if (trimmed === "<ComponentLinks />") return [docIndex(COMPONENTS)];
      if ((m = trimmed.match(/^<ComponentPreview code=\{(\w+)\}[^>]*>$/)) && files[m[1]!])
        return [`\`\`\`${posix.extname(files[m[1]!]!).slice(1)} title="${posix.basename(files[m[1]!]!)}"`, read(files[m[1]!]!).trim(), "```"];
      if ((m = trimmed.match(/^<PackageManagers dlx="([^"]+)" \/>$/))) return ["```bash", `npx ${m[1]}`, "```"];
      if ((m = trimmed.match(/^<PackageManagers install="([^"]+)" \/>$/))) return ["```bash", `npm install ${m[1]}`, "```"];
      if ((m = trimmed.match(/^<PropsTable rows=\{api\.(\w+)\} \/>$/))) return [propsTable(tables[m[1]!] as PropRow[])];
      if ((m = trimmed.match(/^<AttrTable head=\{(\[.*\])\} rows=\{api\.(\w+)\} \/>$/))) return [table(JSON.parse(m[1]!), tables[m[2]!] as string[][])];
      if ((m = trimmed.match(/^<DefList rows=\{api\.(\w+)\} \/>$/)))
        return (tables[m[1]!] as string[][]).map(([term, description]) => `- ${code(term!)}: ${description}`);
      if (trimmed === "<Steps>") step = 0;
      if ((m = trimmed.match(/^<Step title="([^"]+)"\s*\/?>$/))) return [`${++step}. ${m[1]}`];
      if ((m = trimmed.match(/^<TabPanel label="([^"]+)">$/))) return [`### ${m[1]}`];
      if (/^(import|export) /.test(line) || /^<\/?[A-Za-z][\w.]*(\s[^>]*)?\/?>$/.test(trimmed)) return [];
      return [line.replace(/\s*\{#[\w-]+\}$/, "").replace(/<span [^>]*\/>/g, "")];
    })
    .join("\n")
    .replace(/\]\(\//g, `](${SITE}/`)
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

type Page = { title: string; description: string; body: string };

function page(dir: string): Page {
  const source = read(`${dir}/page.mdx`);
  const [, yaml = "", rest = source] = source.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/) ?? [];
  const meta = Object.fromEntries(yaml.split("\n").map((line) => line.split(/:\s*(.*)/s).slice(0, 2)));
  return { title: meta.title ?? dir, description: meta.description ?? "", body: toMarkdown(dir, rest) };
}

const docs = () => page("src/pages/home");
const example = (name: string) => page(`src/pages/examples/${name}`);
const doc = (id: string) => page(`src/pages/docs/${id}`);

const docIndex = (links: { id: string; href: string }[]) =>
  links
    .filter((l) => DOC_IDS.includes(l.id))
    .map((l) => {
      const { title, description } = doc(l.id);
      return `- [${title}](${SITE}/docs/${l.id}.md): ${description}`;
    })
    .join("\n");

function document(p: Page, url: string) {
  return `# ${p.title}\n\n${p.description}\n\n${url}\n\n${p.body}\n`;
}

const index = (link: (name: string) => string) =>
  NAMES.map((name) => {
    const { title, description } = example(name);
    return `- [${title}](${link(name)}): ${description}`;
  }).join("\n");

type Route = { type: "text/markdown" | "text/plain" | "application/xml"; render: () => string };

export const ROUTES: Record<string, Route> = {
  "docs.md": { type: "text/markdown", render: () => document(docs(), `Live docs: ${SITE}/`) },
  "examples.md": {
    type: "text/markdown",
    render: () => `# Examples\n\nRecipes and integrations to copy into your app.\n\n${index((name) => `${SITE}/examples/${name}.md`)}\n`,
  },
  ...Object.fromEntries(
    NAMES.map((name) => [
      `examples/${name}.md`,
      { type: "text/markdown", render: () => document(example(name), `Live example: ${SITE}/examples/${name}/`) } satisfies Route,
    ]),
  ),
  ...Object.fromEntries(
    DOC_IDS.map((id) => [`docs/${id}.md`, { type: "text/markdown", render: () => document(doc(id), `Live docs: ${SITE}/docs/${id}/`) } satisfies Route]),
  ),
  "llms.txt": {
    type: "text/plain",
    render: () => `# ${NAME}

> ${docs().description.replace(/\.$/, "")} (@editor-components/react).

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
${docIndex(SECTIONS)}

## Components

${docIndex(COMPONENTS)}
- [Registry index](${SITE}/r/registry.json): every shadcn/ui item; add one with \`npx shadcn@latest add ${SITE}/r/<item>.json\`.

## Examples

- [Examples](${SITE}/examples.md): index of the recipes.
${index((name) => `${SITE}/examples/${name}.md`)}
- [Source](${REPO}): the packages and this site.
`,
  },
  "robots.txt": { type: "text/plain", render: () => `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n` },
  "sitemap.xml": {
    type: "application/xml",
    render: () =>
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${Object.values(PAGES)
        .map((page) => `  <url><loc>${pageUrl(page)}</loc></url>`)
        .join("\n")}\n</urlset>\n`,
  },
};

export function markdownDocs(): Plugin {
  return {
    name: "markdown-docs",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const route = ROUTES[(req.url ?? "").split("?")[0]!.replace(/^\//, "")];
        if (!route) return next();
        res.setHeader("Content-Type", `${route.type}; charset=utf-8`);
        res.end(route.render());
      });
    },
    generateBundle() {
      if (this.environment && this.environment.name !== "client") return;
      for (const [fileName, route] of Object.entries(ROUTES)) this.emitFile({ type: "asset", fileName, source: route.render() });
    },
  };
}
