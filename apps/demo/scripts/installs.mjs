// Where `shadcn add` puts each registry file in an app, as the `@/` path its imports name: a part
// (`registry:ui`) in `components/ui`, a block or component in `components`, a library in `lib`, a
// file at its target. The demo resolves every folder to `registry/`, so an import from the wrong one
// builds here and fails once installed; build-registry.mjs and check-usage.mjs check against this.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const demo = fileURLToPath(new URL("..", import.meta.url));
const FOLDERS = {
  "registry:ui": "components/ui",
  "registry:component": "components",
  "registry:block": "components",
  "registry:lib": "lib",
  "registry:hook": "hooks",
};

/** The registry's items, from registry.json. */
export const registryItems = JSON.parse(readFileSync(join(demo, "registry.json"), "utf8")).items;

/** Each installed file's `@/` path (`@/components/ui/editor-menu`) → its item and its source here. */
export const installs = new Map(
  registryItems.flatMap((item) =>
    item.files.map((file) => {
      const at = file.target ? file.target.replace(/^@?components\//, "components/") : `${FOLDERS[file.type]}/${file.path.split("/").pop()}`;
      return [`@/${at.replace(/\.(tsx?|css)$/, "")}`, { item: item.name, source: join(demo, file.path) }];
    }),
  ),
);
