import { readFileSync } from "node:fs";
import type { HtmlTagDescriptor, Plugin } from "vite";
import { DOC_IDS } from "../src/lib/docs";
import { EXAMPLES } from "../src/lib/examples";

export const SITE = "https://editor-components.brianhung.me";
export const NAME = "Editor Components";
const TAGLINE = "Unstyled, composable rich-text editor for React, on ProseMirror.";
const PACKAGE = "@editor-components/react";
export const REPO = "https://github.com/BrianHung/editor";

type Page = { entry: string; heading: string; description: string; title?: string };

const EXAMPLE_IDS = EXAMPLES.map((e) => e.id);

function frontmatter(path: string): Record<string, string> {
  const yaml = readFileSync(new URL(`../${path}`, import.meta.url), "utf8").match(/^---\n([\s\S]*?)\n---\n/)?.[1] ?? "";
  return Object.fromEntries(yaml.split("\n").map((line) => line.split(/:\s*(.*)/s).slice(0, 2)));
}

function example(name: string): Page {
  const { title = name, description = "" } = frontmatter(`src/pages/examples/${name}/page.mdx`);
  return { entry: `examples/${name}/index.html`, heading: title, description };
}

function doc(id: string): Page {
  const { title = id, description = "" } = frontmatter(`src/pages/docs/${id}/page.mdx`);
  return { entry: `docs/${id}/index.html`, heading: title, description };
}

export const PAGES = {
  main: { entry: "index.html", heading: NAME, title: `${NAME} · Unstyled, composable rich-text editor for React`, description: TAGLINE },
  gallery: {
    entry: "gallery/index.html",
    heading: "Gallery",
    description: "Page editors, message boxes, slash menus, formatting toolbars, and equation editors for React, in five looks.",
  },
  examples: {
    entry: "examples/index.html",
    heading: "Examples",
    description: "Rich-text editor recipes to copy into your app.",
  },
  ...Object.fromEntries(EXAMPLE_IDS.map((name) => [name, example(name)])),
  ...Object.fromEntries(DOC_IDS.map((id) => [`docs/${id}`, doc(id)])),
} satisfies Record<string, Page>;

export const entries = Object.fromEntries(Object.entries(PAGES).map(([name, page]) => [name, page.entry]));

export const pageUrl = ({ entry }: Page) => `${SITE}/${entry.replace(/index\.html$/, "")}`;

const pageTitle = (page: Page) => page.title ?? `${page.heading} · ${NAME}`;

const nav = Object.values(PAGES)
  .map((page) => `<li><a href="${pageUrl(page)}">${page.heading}</a></li>`)
  .join("");

const meta = (key: "name" | "property", values: Record<string, string | number>) =>
  Object.entries(values).map(([k, content]): HtmlTagDescriptor => ({ tag: "meta", attrs: { [key]: k, content: String(content) } }));

const jsonLd = (page: Page) => ({
  "@context": "https://schema.org",
  "@type": "SoftwareSourceCode",
  name: NAME,
  alternateName: PACKAGE,
  description: page.description,
  url: pageUrl(page),
  codeRepository: REPO,
  programmingLanguage: "TypeScript",
  runtimePlatform: "React",
  license: "https://opensource.org/licenses/MIT",
  sameAs: `https://www.npmjs.com/package/${PACKAGE}`,
  author: { "@type": "Person", name: "Brian Hung", url: "https://www.brianhung.me/" },
});

// A docs page: an article about the software, part of the site
const articleLd = (page: Page) => ({
  "@context": "https://schema.org",
  "@type": "TechArticle",
  headline: page.heading,
  description: page.description,
  url: pageUrl(page),
  about: { "@type": "SoftwareSourceCode", name: NAME, codeRepository: REPO },
  isPartOf: { "@type": "WebSite", name: NAME, url: `${SITE}/` },
});

const ld = (page: Page) => (page === PAGES.main ? jsonLd(page) : page.entry.startsWith("docs/") ? articleLd(page) : null);

function head(page: Page): HtmlTagDescriptor[] {
  const url = pageUrl(page);
  const title = pageTitle(page);
  return [
    { tag: "title", children: title },
    ...meta("name", { description: page.description }),
    { tag: "link", attrs: { rel: "canonical", href: url } },
    { tag: "link", attrs: { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" } },
    { tag: "meta", attrs: { name: "theme-color", media: "(prefers-color-scheme: light)", content: "#ffffff" } },
    { tag: "meta", attrs: { name: "theme-color", media: "(prefers-color-scheme: dark)", content: "#0a0a0a" } },
    ...meta("property", {
      "og:type": "website",
      "og:site_name": NAME,
      "og:title": title,
      "og:description": page.description,
      "og:url": url,
    }),
    ...meta("name", { "twitter:card": "summary", "twitter:title": title, "twitter:description": page.description }),
    ...(ld(page) ? [{ tag: "script", attrs: { type: "application/ld+json" }, children: JSON.stringify(ld(page)) }] : []),
    { tag: "noscript", injectTo: "body-prepend", children: `<h1>${page.heading}</h1><p>${page.description}</p><ul>${nav}</ul>` },
  ];
}

export function site(): Plugin {
  let root = "";
  return {
    name: "site",
    configResolved(config) {
      root = config.root;
    },
    // Dev hands HTML over by absolute path or URL path, the build by URL path.
    transformIndexHtml(html, { path }) {
      const entry = (path.startsWith(root) ? path.slice(root.length) : path).replace(/^\//, "");
      const page = Object.values(PAGES).find((p) => p.entry === entry);
      return page ? { html, tags: head(page).map((tag) => ({ injectTo: "head", ...tag })) } : html;
    },
  };
}
