// What a registry item needs, read from the registry the site serves (apps/demo/public/r), so the
// Manual tabs list what `shadcn add` would install.
import registry from "../../../demo/public/r/registry.json" with { type: "json" };
import { DOC_FOR_ITEM, PLUMBING } from "./items.ts";

type Css = { [key: string]: string | Css };
type Item = { name: string; type?: string; dependencies?: string[]; registryDependencies?: string[]; css?: Css };

const items = new Map<string, Item>((registry.items as Item[]).map((item) => [item.name, item]));
// Ours are `@editor/<name>`; a bare name (`button`, `utils`) is shadcn/ui's own.
const ours = (dep: string) => dep.startsWith("@editor/");

/** `names` and every registry item they need, in the order they are reached; and the shadcn/ui components they use. */
function walk(names: string[]) {
  const seen = new Set<string>();
  const shadcn = new Set<string>();
  const visit = (name: string) => {
    const item = items.get(name);
    if (!item) throw new Error(`No registry item "${name}"`);
    if (seen.has(name)) return;
    seen.add(name);
    for (const dep of item.registryDependencies ?? []) {
      if (ours(dep)) visit(dep.slice("@editor/".length));
      else if (dep !== "utils") shadcn.add(dep);
    }
  };
  for (const name of names) visit(name);
  return { items: [...seen], shadcn: [...shadcn].sort() };
}

/** `names` and every registry item they need, in the order they are reached. */
export const registryItems = (names: string[]): string[] => walk(names).items;

/** The shadcn/ui components `list` (a comma-separated list of items) and what it needs compose. */
export const registryShadcn = (list: string): string[] => walk(list.split(",").map((s) => s.trim())).shadcn;

/** The npm packages `names` and the items they need install, pinned as the registry pins them. */
export function registryPackages(names: string[]): string[] {
  return [...new Set(registryItems(names).flatMap((name) => items.get(name)?.dependencies ?? []))];
}

/** The install command's arguments for `items`, a comma-separated list of registry items. */
export const registryInstall = (list: string) => `-E ${registryPackages(list.split(",").map((s) => s.trim())).join(" ")}`;

/** The items `item` needs besides itself, for "copy these too". */
export const registryNeeds = (list: string) => {
  const own = list.split(",").map((s) => s.trim());
  return registryItems(own).filter((name) => !own.includes(name));
};

/**
 * Where an item is documented: its own page, or the page (and section) DOC_FOR_ITEM names. Plumbing,
 * a `registry:lib` or an item in PLUMBING that has no such entry, has none, as shadcn's `lib/utils` has none.
 */
export function registryDoc(name: string): string | undefined {
  const doc = DOC_FOR_ITEM[name];
  if (!doc && (items.get(name)?.type === "registry:lib" || PLUMBING.has(name))) return undefined;
  const [page, section] = (doc ?? name).split("#");
  return `/docs/${page}/${section ? `#${section}` : ""}`;
}

/** An item's `css` as the CSS `shadcn add` writes into the app's CSS file: statements first, then blocks. */
function cssText(css: Css, indent = ""): string {
  return Object.entries(css)
    .map(([key, value]) => {
      if (typeof value === "string") return `${indent}${key}: ${value};`;
      if (key.startsWith("@") && !Object.keys(value).length) return `${indent}${key};`;
      return `${indent}${key} {\n${cssText(value, `${indent}  `)}\n${indent}}`;
    })
    .join("\n");
}

/** What `list` (a comma-separated list of items) adds to the app's CSS file, themselves only; empty when nothing. */
export const registryCss = (list: string): string =>
  list
    .split(",")
    .map((name) => items.get(name.trim())?.css)
    .filter((css): css is Css => !!css)
    .map((css) => cssText(css))
    .join("\n\n");
