// Fails when a package README's "Entry points" table drifts from the package's API snapshot: a name it
// lists that the entry point doesn't export, or anything the entry exports (a value or a type) that it omits.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../packages/", import.meta.url));

/** Each entry point's exports, from the snapshot: `{ ".": { values, types } }`. */
function exportsOf(snap) {
  const entries = {};
  let entry;
  for (const line of snap.split("\n")) {
    const head = /^\/\/ (\.\S*)$/.exec(line);
    if (head) entries[(entry = head[1])] = { values: new Set(), types: new Set() };
    if (!entry) continue;
    const { values, types } = entries[entry];
    const list = /^export (type )?\{(.*)\};$/.exec(line);
    if (list)
      for (const raw of list[2].split(",")) {
        const spec = raw.trim();
        if (!spec) continue;
        const name = spec
          .split(/\s+as\s+/)
          .pop()
          .replace(/^type\s+/, "");
        (list[1] || spec.startsWith("type ") ? types : values).add(name);
      }
    const decl = /^export (?:declare )?(?:(function|const|let|class|enum)|type|interface) (\w+)/.exec(line);
    if (decl) (decl[1] ? values : types).add(decl[2]);
  }
  return entries;
}

let failed = 0;
for (const dir of readdirSync(root)) {
  const readme = join(root, dir, "README.md");
  const snapfile = join(root, dir, "test/__snapshots__/api.d.ts.snap");
  if (!existsSync(readme) || !existsSync(snapfile)) continue;
  const pkg = JSON.parse(readFileSync(join(root, dir, "package.json"), "utf8")).name;
  const entries = exportsOf(readFileSync(snapfile, "utf8"));
  for (const m of readFileSync(readme, "utf8").matchAll(/^\| `(@editor-components\/[^`]+)` \| (.*) \|$/gm)) {
    const entry = m[1] === pkg ? "." : `.${m[1].slice(pkg.length)}`;
    const own = entries[entry];
    if (!own) continue;
    // `Composer.*` and `Editor.Root` name the namespace; `BlockHandle` (`Root`, `Add`) lists its parts, which aren't exports.
    const listed = new Set([...m[2].replace(/\([^)]*\)/g, "").matchAll(/`([A-Za-z_$][\w$]*)(?:\.[\w$*]+)?`/g)].map((n) => n[1]));
    const stale = [...listed].filter((n) => !own.values.has(n) && !own.types.has(n));
    const missing = [...own.values, ...own.types].filter((n) => !listed.has(n));
    for (const [what, names] of [
      ["lists, but doesn't export", stale],
      ["exports, but doesn't list", missing],
    ])
      if (names.length) {
        console.error(`packages/${dir}/README.md: ${m[1]} ${what}: ${names.join(", ")}`);
        failed++;
      }
  }
}
if (failed) process.exit(1);
console.log("Every README's entry points match its API snapshot.");
