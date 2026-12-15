// The design tokens, read from @editor-components/react's tokens.css: each `--editor-*` token set on
// `:root`, its light and dark defaults, and the comment above its group, by family (the name's
// second word: `--editor-menu-*` is the menu's; families of one or two are the text's).
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const file = fileURLToPath(new URL("../../../packages/react/src/styles/tokens.css", import.meta.url));

const code = (text: string) => `\`${text.replace(/`/g, "'")}\``;

/** Each family's rows: the token, its default (light, then dark when they differ) and what it styles. */
export function tokenTables(): Record<string, string[][]> {
  const css = readFileSync(file, "utf8");
  const start = css.indexOf(":where(:root) {");
  if (start < 0) throw new Error("tokens.css: no :where(:root) block");
  const body = css.slice(start, css.indexOf("\n  }", start));
  const families: Record<string, string[][]> = {};
  let note = "";
  for (const m of body.matchAll(/\/\*([\s\S]*?)\*\/|(--editor-[\w-]+):\s*([^;]+);/g)) {
    if (m[1] !== undefined) {
      const comment = m[1].replace(/\s+/g, " ").trim();
      // "Unset, with a fallback: …" names tokens with no default; they get a row of their own.
      const at = comment.search(/\bUnset\b/);
      note = at < 0 ? comment : comment.slice(0, at).trim();
      if (at >= 0) {
        const unset = comment.slice(at);
        const names = [...new Set(unset.match(/(?<!to )--editor-[\w-]+/g) ?? [])];
        const family = names[0]?.split("-")[3] ?? "editor";
        if (names.length) (families[family] ??= []).push([names.map(code).join(", "), "unset", unset]);
      }
      continue;
    }
    const [, , name = "", value = ""] = m;
    const pair = /^light-dark\((.*),\s*([^,]+)\)$/.exec(value.trim());
    const fallback = pair ? `${code(pair[1] ?? "")} / ${code(pair[2] ?? "")}` : code(value.trim());
    const family = name.split("-")[3] ?? "editor";
    (families[family] ??= []).push([code(name), fallback, note]);
    // A group's comment describes the first of its tokens; the rest are its neighbours.
    note = "";
  }
  // Families of one or two tokens (`--editor-foreground`, `--editor-h1-size`) are the text's.
  const grouped: Record<string, string[][]> = { text: [] };
  for (const [family, rows] of Object.entries(families)) {
    if (rows.length < 3) grouped.text?.push(...rows);
    else grouped[family] = rows;
  }
  return grouped;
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
  "table-of-contents": ["toc"],
  video: ["media"],
};

/** Each token's default, light / dark, and the comment above its group, from tokens.css. */
function tokenIndex(): Map<string, [string, string]> {
  const index = new Map<string, [string, string]>();
  for (const rows of Object.values(tokenTables()))
    for (const [names = "", value = "", note = ""] of rows)
      for (const name of names.match(/--editor-[\w-]+/g) ?? []) if (value !== "unset" || !index.has(name)) index.set(name, [value, note]);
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
  const rowsOf = (source: string) => {
    const set = new Set([...source.matchAll(/(--editor-[\w-]+)\s*:/g)].map((m) => m[1]));
    return [...tokensIn(source, utilities)]
      .filter(([name]) => !set.has(name) || index.has(name))
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, fallback]) => {
        const value = index.get(name)?.[0];
        const unset = fallback ? `unset, falls back to ${code(fallback)}` : assigned.has(name) ? "set by the component" : "unset";
        return [code(name), value && value !== "unset" ? value : unset];
      });
  };
  const pages: Record<string, Record<string, string[][]>> = {};
  const assigned = setByComponents();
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
      const rows = rowsOf(readFileSync(root(`packages/${pkg}/src/styles.css`), "utf8"));
      if (rows.length) (pages[page] ??= {})[`@editor-components/${pkg} styles`] = rows;
    }
  return pages;
}
