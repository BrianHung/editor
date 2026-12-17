// Writes scripts/rename/map.json from docs/naming.md: the rename table's rows, and the facet renames
// in the paragraph after it. Run it again when naming.md changes; apply.ts reads only map.json.
//
//   node scripts/rename/gen-map.ts
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const naming = readFileSync(`${root}docs/naming.md`, "utf8");

/**
 * One rename. `kind` says what a reference becomes:
 * - `rename`: the identifier, `defineBold` to `bold`.
 * - `facetOf`: a call to the facet's `of`, `defineKeymap(keys)` to `keymap.of(keys)`.
 * - `define`: a static `define` on a class, `defineFacet(spec)` to `Facet.define(spec)`.
 * - `member`: a member of a feature, `defineHeadingMarkdown()` to `heading.markdown()` (R16).
 * - `remove`: the call goes, as its feature brings it (`defineText` into `doc()`).
 * - `split`: folds into several features; always by hand.
 * - `facetsMember`: `facets.keymaps` to the exported facet `keymap`.
 */
type Entry =
  | { kind: "rename"; old: string; new: string; note?: string }
  | { kind: "facetOf"; old: string; new: string; facet: string; note?: string }
  | { kind: "define"; old: string; new: string; class: string; note?: string }
  | { kind: "member"; old: string; new: string; feature: string; member: string; note?: string }
  | { kind: "remove"; old: string; new: string; into?: string; note?: string }
  | { kind: "split"; old: string; new: string; into: string[]; member: string; note?: string }
  | { kind: "facetsMember"; old: string; new: string; note?: string };

const code = (cell: string) => [...cell.matchAll(/`([^`]+)`/g)].map((m) => m[1] as string);
const bare = (call: string) => call.replace(/\(.*$/, "");

/** The member a companion becomes: `defineHeadingMarkdown` is `heading.markdown`, `defineCodeBlockViews` `codeBlock.views`. */
const memberOf = (old: string) => (/Markdown$/.test(old) ? "markdown" : "views");

const entries: Entry[] = [];
const table = naming.slice(naming.indexOf("## Rename table"));
for (const line of table.split("\n")) {
  const cells = line.split("|").map((c) => c.trim());
  if (cells.length < 5) continue;
  const [, nowCell = "", newCell = "", , noteCell = ""] = cells;
  const old = code(nowCell)[0];
  if (!old || !/^define/.test(old)) continue;
  const names = code(newCell);
  const note = noteCell || undefined;
  const target = names[0] ?? "";
  const withNote = <E extends Entry>(e: E): E => (note ? { ...e, note } : e);
  if (/^removed/.test(newCell)) entries.push(withNote({ kind: "remove", old, new: "" }));
  else if (/^folded into/.test(newCell)) {
    const features = names.filter((n) => /^\w+\(/.test(n)).map(bare);
    const member = memberOf(old);
    if (old === "defineText") entries.push(withNote({ kind: "remove", old, new: "doc", into: "doc" }));
    else if (features.length > 1) entries.push(withNote({ kind: "split", old, new: features.map((f) => `${f}.${member}`).join(", "), into: features, member }));
    else entries.push(withNote({ kind: "member", old, new: `${features[0]}.${member}`, feature: features[0] as string, member }));
  } else if (/^[A-Z]\w*\.define\(/.test(target)) {
    const cls = target.slice(0, target.indexOf("."));
    entries.push(withNote({ kind: "define", old, new: `${cls}.define`, class: cls }));
  } else if (/^\w+\.of\(/.test(target)) {
    const facet = target.slice(0, target.indexOf("."));
    entries.push(withNote({ kind: "facetOf", old, new: `${facet}.of`, facet }));
  } else if (target) entries.push(withNote({ kind: "rename", old, new: bare(target) }));
  else throw new Error(`naming.md: can't read the new name of ${old}: ${newCell}`);
}

// The facet paragraph: "`facets.nodes` becomes `nodeSpecs`", "`a` and `b` become `c` and `d`".
const paragraph = table.slice(table.indexOf("Facets renamed by R12"));
const prose = paragraph.slice(0, paragraph.indexOf("\n\n") === -1 ? undefined : paragraph.indexOf("\n\n")).replace(/\s+/g, " ");
const facetRename = (old: string, to: string) =>
  old.startsWith("facets.")
    ? entries.push({ kind: "facetsMember", old, new: to })
    : entries.push({ kind: "rename", old, new: to, note: "Facet named for one input (R12)" });
for (const m of prose.matchAll(/`([\w.]+)` becomes `(\w+)`/g)) facetRename(m[1] as string, m[2] as string);
for (const m of prose.matchAll(/`(\w+)` and `(\w+)` become `(\w+)` and `(\w+)`/g)) {
  facetRename(m[1] as string, m[3] as string);
  facetRename(m[2] as string, m[4] as string);
}

// Helpers v3-marijn adds beside the table's (`.of` on its exported facets); same rule as `defineKeymap`.
for (const [old, facet] of [
  ["defineBlockMarks", "blockMarks"],
  ["defineDispatchFilter", "dispatchFilter"],
] as const)
  if (!entries.some((e) => e.old === old))
    entries.push({ kind: "facetOf", old, new: `${facet}.of`, facet, note: "Not in naming.md's table: added by v3-marijn" });

const seen = new Set<string>();
for (const e of entries) {
  if (seen.has(e.old)) throw new Error(`naming.md: ${e.old} is renamed twice`);
  seen.add(e.old);
}

const map = {
  $comment: "Generated by scripts/rename/gen-map.ts from docs/naming.md; edit naming.md and regenerate.",
  methods: [{ type: "NamedCommand", old: "bind", new: "keys", note: "R10: never shadow Function.prototype.bind" }],
  entries,
};
writeFileSync(`${root}scripts/rename/map.json`, `${JSON.stringify(map, null, 2)}\n`);
const count = (k: string) => entries.filter((e) => e.kind === k).length;
console.log(
  `map.json: ${entries.length} names (${["rename", "facetOf", "define", "member", "remove", "split", "facetsMember"].map((k) => `${count(k)} ${k}`).join(", ")}), 1 method`,
);
