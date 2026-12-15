// What a registry item needs, read from the registry the site serves (apps/demo/public/r), so the
// Manual tabs list what `shadcn add` would install.
import registry from "../../../demo/public/r/registry.json" with { type: "json" };

type Item = { name: string; dependencies?: string[]; registryDependencies?: string[] };

const items = new Map<string, Item>((registry.items as Item[]).map((item) => [item.name, item]));
const nameOf = (dep: string) => dep.replace(/^.*\/r\//, "").replace(/\.json$/, "");

/** `names` and every registry item they need, in the order they are reached. */
export function registryItems(names: string[]): string[] {
  const seen = new Set<string>();
  const visit = (name: string) => {
    const item = items.get(name);
    if (!item) {
      if (name === "utils") return;
      throw new Error(`No registry item "${name}"`);
    }
    if (seen.has(name)) return;
    seen.add(name);
    for (const dep of item.registryDependencies ?? []) visit(nameOf(dep));
  };
  for (const name of names) visit(name);
  return [...seen];
}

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
