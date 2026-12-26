// Fails on a `data-*` attribute that breaks the convention in docs/api-conventions.md ("data-*
// attributes"): an element that draws a node says so with `data-node="<node name>"`, a part with
// `data-slot="<feature>-<part>"`, and every other `data-*` is a state or a value. So a bare flag
// (`data-x=""`) set in the packages or the registry must be a state this list names; a new one that
// names an element instead belongs in `data-node` or `data-slot`.
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const STATES = new Set(
  [
    "active",
    "arriving",
    "block-selected",
    // A table's cells in a cell selection, and the editor while the pointer is on a column's border.
    "cell-selected",
    "column-resizing",
    "copied",
    "docked",
    "commenting",
    "cover",
    "dragging",
    "editing",
    "empty",
    "expanded",
    "fill",
    "faded",
    "focus-mode",
    "focused",
    "folded",
    "full-width",
    "highlighted",
    "icon",
    "idle",
    "image",
    // Base UI's: a popup opened by a key, shown at once.
    "instant",
    "leaving",
    "line-numbers",
    "list-checked",
    "list-collapsed",
    "loading",
    "menu-open",
    "near",
    "page",
    "pasted",
    "repositioning",
    "resizing",
    "selected",
    "small-text",
    "streaming",
    "stuck",
    "submenu",
    // Shown by a finger: the block handle, whose buttons then take a finger's target.
    "touch",
    "unsupported",
    "wrap",
    // Decorations, which mark a range of the text rather than draw an element of their own.
    "code-token",
    "collaborator-selection",
    "comment",
    "search-match",
    "inactive-selection",
    "table-preview",
    "drop-target",
    // A popup part's membership, beside its own `data-slot`.
    "popup-part",
    "block-handle-part",
  ].map((name) => `data-${name}`),
);

const FLAG = [
  /(data-[a-z-]+)=""/g,
  /"(data-[a-z-]+)": ""/g,
  /setAttribute\("(data-[a-z-]+)", ""\)/g,
  /toggleAttribute\("(data-[a-z-]+)"/g,
  /(data-[a-z-]+)=\{[^}]*\? "" : undefined\}/g,
];

const files = execFileSync("git", ["ls-files", "packages/*/src/**", "apps/demo/registry/**"], { encoding: "utf8" })
  .split("\n")
  .filter((f) => /\.tsx?$/.test(f));
const bad = [];
for (const file of files) {
  const lines = readFileSync(file, "utf8").split("\n");
  lines.forEach((line, i) => {
    for (const pattern of FLAG) for (const [, name] of line.matchAll(pattern)) if (!STATES.has(name)) bad.push(`${file}:${i + 1}: ${name}`);
  });
}
if (bad.length) {
  console.error(
    `A bare data-* flag that isn't a known state. An element that draws a node takes data-node="<node name>", a part data-slot="<feature>-<part>"; a new state goes in scripts/check-data-attrs.mjs.\n${bad.join("\n")}`,
  );
  process.exit(1);
}

// Tailwind reads `_` in a variant's value as a space, so `data-[node=math_block]` selects
// `[data-node="math block"]`, which nothing has. The editor writes its names kebab-case (`data-node`,
// `data-in`, `data-after`), so a value with `_` in a `data-*` selector never matches.
// A variant is `data-[…]`, or an arbitrary one, `[[data-…]…]`; a selector in code (`li[data-type=todo_item]`) is HTML's own.
const SNAKE = /(?:data-\[[a-z-]+|\[\[data-[a-z-]+)[\^$*~|]?=["']?[a-z0-9-]*_[a-z0-9_-]*/g;
const sources = execFileSync("git", ["ls-files", "packages/*/src/**", "apps/demo/registry/**", "apps/demo/src/**", "apps/demo/e2e/**", "apps/site/**"], {
  encoding: "utf8",
})
  .split("\n")
  .filter((f) => /\.(tsx?|mdx?|css)$/.test(f));
const snake = [];
for (const file of sources) {
  readFileSync(file, "utf8")
    .split("\n")
    .forEach((line, i) => {
      for (const [match] of line.matchAll(SNAKE)) snake.push(`${file}:${i + 1}: ${match}`);
    });
}
if (snake.length) {
  console.error(
    `A data-* selector whose value has "_", which Tailwind reads as a space: write the name kebab-case (data-[node=math-block]).\n${snake.join("\n")}`,
  );
  process.exit(1);
}
