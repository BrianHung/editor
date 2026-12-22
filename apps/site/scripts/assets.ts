// Writes public/ before `next dev` and `next build`: editor-components' static files (the shadcn
// registry at /r/, the favicon, the demos' images), copied from apps/demo so they have one
// source, and the site as text: every page as Markdown (/docs/<id>.md…), llms.txt, robots.txt and
// sitemap.xml. Text files rather than route handlers, so /docs/<id>.md can sit beside /docs/<id>/.
import { cpSync, readFileSync, rmSync } from "node:fs";
import { join, posix } from "node:path";
import { fileURLToPath } from "node:url";
import { type MarkdownRules, markdownTable, mdxPage, pageMarkdown, robotsTxt, sitemapXml, writeFiles } from "@brianhung/docs-ui/markdown";
import * as api from "../src/docs/api.ts";
import { DOC_FOR_ITEM } from "../src/docs/items.ts";
import { partsData } from "../src/docs/parts-data.ts";
import { registryInstall, registryNeeds, registryShadcn } from "../src/docs/registry.ts";

const SITE = "https://editor-components.brianhung.me";
const NAME = "Editor Components";
const REPO = "https://github.com/BrianHung/editor";

const root = fileURLToPath(new URL("..", import.meta.url));
const demo = join(root, "../demo");
const content = join(root, "content");
const out = join(root, "public");

rmSync(out, { recursive: true, force: true });
cpSync(join(demo, "public"), out, { recursive: true });

/**
 * Pages that moved: the guides named for apps, and each parts page, now its component's "Built on"
 * section; and `/docs/`, which has no page of its own, to the introduction. Cloudflare reads
 * `_redirects` from the assets.
 */
const REDIRECTS: [from: string, to: string][] = [
  ["/docs", "/"],
  ["/docs/", "/"],
  ["/docs/build-a-notion-page/", "/docs/build-a-doc-editor/"],
  ["/docs/build-a-linear-issue-editor/", "/docs/build-an-issue-editor/"],
  ["/docs/build-a-slack-message-box/", "/docs/build-a-chat-composer/"],
  ["/docs/build-a-chatgpt-prompt-box/", "/docs/build-a-prompt-box/"],
  ["/docs/build-a-claude-prompt-box/", "/docs/build-a-prompt-box/"],
  ["/docs/autocomplete-parts/", "/docs/autocomplete-menu/#built-on-useautocomplete"],
  ["/docs/block-handle-parts/", "/docs/block-handle/#built-on-useblockhandle"],
  ["/docs/composer-parts/", "/docs/message-composer/#built-on-usecomposer"],
  ["/docs/find-parts/", "/docs/find/#built-on-usefind"],
  ["/docs/link-popover-parts/", "/docs/link-popover/#built-on-uselinkpopover"],
  ["/docs/math-editor-parts/", "/docs/math/#built-on-usematheditor"],
  ["/docs/media-block-parts/", "/docs/image/#built-on-usemediablock"],
  ["/docs/message-parts/", "/docs/message/#built-on-usemessage"],
  ["/docs/table-controls-parts/", "/docs/table/#built-on-usetablecontrols"],
  ["/docs/toolbar-parts/", "/docs/formatting-toolbar/#built-on-usebubblemenu"],
];

// --- Pages, in the sidebar's order (content/meta.json) ---

type Link = { id: string; title: string; href: string };

const read = (path: string) => readFileSync(path, "utf8");
const meta: string[] = JSON.parse(read(join(content, "meta.json"))).pages;

const rules: MarkdownRules = {
  site: SITE,
  tables: api as unknown as MarkdownRules["tables"],
  // `@/registry/x.tsx` is editor-components' registry, `@/pages/examples/<id>/x.tsx` a component's
  // demo and `@/styles/<host>/x.tsx` a gallery host's code; anything else is beside the page
  resolve: (dir, path) =>
    path.startsWith("@/registry/")
      ? join(demo, path.slice(2))
      : path.startsWith("@/pages/") || path.startsWith("@/styles/")
        ? join(demo, "src", path.slice(2))
        : posix.join(dir, path),
  blocks: {
    ComponentLinks: () => docIndex(group("Components")),
    ComponentGrid: () => docIndex(group("Components")),
    RegistryInstall: ({ items = "" }) => `\`\`\`bash\nnpm install ${registryInstall(items)}\n\`\`\``,
    TokenTables: () =>
      Object.entries(api.tokenTables)
        .map(
          ([family, rows]) =>
            `### ${family[0]?.toUpperCase()}${family.slice(1)}\n\n${markdownTable(["Token", "Default (light / dark)", "What it styles"], rows)}`,
        )
        .join("\n\n"),
    PhraseTable: () => markdownTable(["Phrase", "From"], api.phraseRows),
    PartsData: ({ parts = "" }) =>
      partsData(parts)
        .map(([part, rows]) => `\`${part}\`:\n\n${markdownTable(["Attribute", "Description"], rows)}`)
        .join("\n\n"),
    CssVariables: ({ page = "" }) =>
      Object.entries(api.cssVariables[page] ?? {})
        .map(([part, rows], _, all) => `${all.length > 1 ? `${part}:\n\n` : ""}${markdownTable(["Variable", "Default (light / dark)"], rows)}`)
        .join("\n\n"),
    RegistryNeeds: ({ items = "" }) => {
      const needs = registryNeeds(items);
      const shadcn = registryShadcn(items);
      return [
        needs.length ? `Add the items it needs the same way: ${needs.map((n) => `[\`${n}\`](${SITE}/docs/${DOC_FOR_ITEM[n] ?? n}/)`).join(", ")}.` : "",
        shadcn.length ? `It builds on your shadcn/ui components: \`npx shadcn@latest add ${shadcn.join(" ")}\`.` : "",
      ]
        .filter(Boolean)
        .join("\n\n");
    },
  },
};

const page = (path: string) => mdxPage(join(content, path), rules);

// Installation's own samples, so llms.txt's quick start is the page's and can't drift from it
const installation = (() => {
  const text = read(join(content, "docs/installation/index.mdx"));
  const from = (heading: string) => {
    const at = text.indexOf(`\n${heading}\n`);
    if (at < 0) throw new Error(`installation: no "${heading}"`);
    return text.slice(at);
  };
  return {
    /** The fenced sample titled `title` after `heading`. */
    after(heading: string, title: string) {
      const m = new RegExp(`^\`\`\`\\w+ title="${title}"\\n([\\s\\S]*?)^\`\`\`$`, "m").exec(from(heading));
      if (!m?.[1]) throw new Error(`installation: no ${title} sample after "${heading}"`);
      return m[1];
    },
    /** The packages of the first install command after `heading`. */
    install(heading: string) {
      const m = /<PackageManagers install="([^"]+)" \/>/.exec(from(heading));
      if (!m?.[1]) throw new Error(`installation: no install after "${heading}"`);
      return m[1];
    },
  };
})();

/** The sidebar's groups, in order. */
const groups = () => meta.filter((item) => item.startsWith("---")).map((item) => item.slice(3, -3));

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

// In the sidebar's order
const DOCS = meta.filter((item) => item.startsWith("docs/")).map((item) => posix.basename(item));

const home = page(".");

// The pages, for the sitemap: the home page, the gallery and each doc
const PAGES = ["/", "/gallery/", ...DOCS.map((id) => `/docs/${id}/`)];

const files: Record<string, string> = {
  "docs.md": pageMarkdown(home, `Live docs: ${SITE}/`),
  ...Object.fromEntries(DOCS.map((id) => [`docs/${id}.md`, pageMarkdown(page(`docs/${id}`), `Live docs: ${SITE}/docs/${id}/`)])),
  "llms.txt": `# ${NAME}

> ${home.description.replace(/\.$/, "")} (@editor-components/react).

## Quick start

With shadcn/ui, name the registry in \`components.json\`, \`"registries": { "@editor": "${SITE}/r/{name}.json" }\`, then \`npx shadcn@latest add @editor/page-editor\`. It adds \`@editor/init\`, which imports the editor's stylesheets into your CSS:

\`\`\`css
${installation.after("## Components", "app/globals.css")}\`\`\`

Without shadcn/ui, compose the unstyled parts:

\`npm install ${installation.install("## Parts")}\`

\`\`\`tsx
${installation.after("## Parts", "app/page.tsx")}\`\`\`

## Docs

- [${NAME}](${SITE}/docs.md): an overview: getting started, the components, and the packages.
${groups()
  .map((label) => `${label === "Get started" ? "" : `\n## ${label}\n\n`}${docIndex(group(label))}`)
  .join("\n")}
- [Registry index](${SITE}/r/registry.json): every shadcn/ui item; name the registry in components.json, \`"registries": { "@editor": "${SITE}/r/{name}.json" }\`, then add one with \`npx shadcn@latest add @editor/<item>\`.

## Source

- [Source](${REPO}): the packages and this site.
`,
  "robots.txt": robotsTxt(SITE),
  _redirects: REDIRECTS.map(([from, to]) => `${from} ${to} 301\n`).join(""),
  "sitemap.xml": sitemapXml(SITE, PAGES),
};

writeFiles(out, files);
console.log(`public/: ${Object.keys(files).length} text files, and editor-components' registry`);
