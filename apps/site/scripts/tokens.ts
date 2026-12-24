// The design tokens, from @editor-components/react's token table (tokenGroups): each `--editor-*`
// token by its group, with its light and dark defaults and its own description.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { tokenGroups } from "../../../packages/react/src/styles/tokens.ts";

const code = (text: string) => `\`${text.replace(/`/g, "'")}\``;

/** A default as the tables show it: light, then dark when they differ. */
function shown(value: string): string {
  const pair = /^light-dark\((.*),\s*([^,]+)\)$/.exec(value.trim());
  return pair ? `${code(pair[1] ?? "")} / ${code(pair[2] ?? "")}` : code(value.trim());
}

/** Each group's rows, under its heading: the token, its default and what it styles. */
export function tokenTables(): Record<string, string[][]> {
  const tables: Record<string, string[][]> = {};
  for (const { heading, tokens } of tokenGroups)
    tables[heading] = tokens.map(({ name, value, fallback, reads, doc = "" }) => [
      code(name),
      value !== undefined ? shown(value) : fallback ? `unset, falls back to ${code(fallback)}` : reads ? `unset, reads ${shown(reads)}` : "unset",
      doc,
    ]);
  return tables;
}

const root = (path: string) => fileURLToPath(new URL(`../../../${path}`, import.meta.url));

// The package stylesheets a page's component brings, by docs page.
const PACKAGE_STYLES: Record<string, string[]> = {
  "autocomplete-menu": ["autocomplete"],
  "block-handle": ["block-selection"],
  "code-block": ["code-block"],
  collaboration: ["collaboration"],
  columns: ["columns"],
  "comment-composer": ["comments"],
  "diagram-viewer": ["mermaid"],
  embed: ["embed"],
  file: ["media"],
  image: ["media"],
  math: ["math"],
  "mention-menu": ["mentions"],
  message: ["message"],
  "page-header": ["page"],
  table: ["table"],
  "table-of-contents": ["table-of-contents"],
  video: ["media"],
};

/** Each token's default as the tables show it, for those that have one. */
function tokenIndex(): Map<string, string | undefined> {
  const index = new Map<string, string | undefined>();
  for (const { tokens } of tokenGroups) for (const { name, value } of tokens) index.set(name, value === undefined ? undefined : shown(value));
  return index;
}

/** Tailwind's `bg-editor-menu-background` and the like, to the token each utility reads (theme.css). */
function utilityTokens(): Map<string, [string, string | undefined]> {
  const css = readFileSync(root("packages/react/src/styles/theme.css"), "utf8");
  const map = new Map<string, [string, string | undefined]>();
  for (const m of css.matchAll(/--(?:color|font|radius|shadow|text|spacing)-(editor[\w-]*):\s*var\((--editor-[\w-]+)(?:,\s*(.*?))?\);/g))
    if (m[1] && m[2]) map.set(m[1], [m[2], m[3]?.trim()]);
  return map;
}

/** The tokens a source file reads, directly or through a Tailwind utility, with any fallback it gives. */
function tokensIn(source: string, utilities: Map<string, [string, string | undefined]>): Map<string, string | undefined> {
  const found = new Map<string, string | undefined>();
  for (const m of source.matchAll(/var\((--editor-[\w-]+)\s*,\s*([^()]*(?:\([^()]*\)[^()]*)*)\)/g)) if (m[1]) found.set(m[1], m[2]?.trim());
  for (const m of source.matchAll(/(--editor-[\w-]*\w)(?![\w$-])/g)) if (m[1] && !found.has(m[1])) found.set(m[1], undefined);
  for (const m of source.matchAll(/-(editor[\w-]*?)(?![\w-])/g)) {
    const [token, fallback] = (m[1] && utilities.get(m[1])) || [];
    if (token && !found.get(token)) found.set(token, fallback);
  }
  return found;
}

/** Variables a package sets itself, on an element's style or in its stylesheet, for its parts to read. */
function setByComponents(): Set<string> {
  const names = new Set<string>();
  const packages = root("packages");
  for (const pkg of readdirSync(packages)) {
    const src = join(packages, pkg, "src");
    if (!existsSync(src)) continue;
    for (const file of readdirSync(src, { recursive: true, encoding: "utf8" })) {
      if (!/\.(tsx?|css)$/.test(file) || (pkg === "react" && file.startsWith("styles"))) continue;
      const text = readFileSync(join(src, file), "utf8");
      for (const m of text.matchAll(/["'`](--editor-[\w-]+)["'`]|(--editor-[\w-]+)\s*:/g)) names.add(m[1] ?? m[2] ?? "");
    }
  }
  return names;
}

/**
 * The CSS variables each docs page's parts read, by page and then part: a registry item's own files,
 * and the stylesheet of the package that draws its blocks. Rows are the variable and its default (or,
 * for one unset, what it falls back to); what each styles is on the Theming page. A variable a part
 * only sets for its children (`--editor-x: …`) is left out.
 */
export function cssVariables(docForItem: Record<string, string>): Record<string, Record<string, string[][]>> {
  const index = tokenIndex();
  const utilities = utilityTokens();
  const registry = JSON.parse(readFileSync(root("apps/demo/public/r/registry.json"), "utf8")) as {
    items: { name: string; title: string }[];
  };
  const assigned = setByComponents();
  const rowsOf = (source: string) => {
    const set = new Set([...source.matchAll(/(--editor-[\w-]+)\s*:/g)].map((m) => m[1]));
    return [...tokensIn(source, utilities)]
      .filter(([name]) => !set.has(name) || index.has(name))
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, fallback]) => {
        const value = index.get(name);
        const unset = fallback ? `unset, falls back to ${code(fallback)}` : assigned.has(name) ? "set by the component" : "unset";
        return [code(name), value ?? unset];
      });
  };
  const pages: Record<string, Record<string, string[][]>> = {};
  for (const { name, title } of registry.items) {
    const page = docForItem[name] ?? name;
    const item = JSON.parse(readFileSync(root(`apps/demo/public/r/${name}.json`), "utf8")) as {
      files: { content: string }[];
    };
    const rows = rowsOf(item.files.map((f) => f.content).join("\n"));
    if (rows.length) (pages[page] ??= {})[title] = rows;
  }
  for (const [page, packages] of Object.entries(PACKAGE_STYLES))
    for (const pkg of packages) {
      // a package that draws nothing of a look ships no sheet
      if (!existsSync(root(`packages/${pkg}/src/styles.css`))) continue;
      const rows = rowsOf(readFileSync(root(`packages/${pkg}/src/styles.css`), "utf8"));
      if (rows.length) (pages[page] ??= {})[`@editor-components/${pkg} styles`] = rows;
    }
  return pages;
}
