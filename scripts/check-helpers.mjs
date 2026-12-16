// Fails where a package writes out by hand what core has a helper for, so each rule lives once and
// a reader learns one name for it. Core itself defines the helpers, so it is exempt.
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const files = execFileSync("git", ["ls-files", "packages/*/src/**.ts", "packages/*/src/**.tsx"], { encoding: "utf8" })
  .split("\n")
  .filter((f) => /\.tsx?$/.test(f) && !f.startsWith("packages/core/"));

/** Each hand-written form, and the helper that says it. */
const rules = [
  { form: /["']addToHistory["']/, use: "skipHistory(tr) or skipsHistory(tr) from @editor-components/core" },
  { form: /\.deletedAfter\b/, use: "mapPos(pos, mapping) or mapPosOrNull from @editor-components/core" },
  { form: /as unknown as \{ meta\b/, use: "copyMeta(from, to) from @editor-components/core/binding" },
  { form: /\/Mac\|iP/, use: "prosemirror-keymap's own `Mod`, or a named command, rather than a test of the platform" },
];

/**
 * Where a node's attribute is read by name rather than through the reader its specs make
 * (`attrsReader`): helpers that probe a node of any type, which may not have the attribute.
 */
const attrProbes = new Map([
  ["packages/block-ids/src/index.ts", "`blockIdOf`: the id defineBlockIds adds to any block type"],
  ["packages/extensions/src/block-width/index.ts", "`blockWidthOf`: the layout defineBlockWidth adds to any block type"],
  ["packages/extensions/src/text-align/index.ts", "`alignmentOf`: the alignment defineTextAlign adds to any textblock"],
  ["packages/media/src/schema.ts", "`textAttr` and the like: a source or an upload any media block may name"],
  ["packages/mermaid/src/index.ts", "`codePreviewOf`: the preview defineMermaid adds to code blocks, when it is there"],
  ["packages/code-highlights/src/draw.ts", "`languageOf`: any node of code, a code block's or an equation's"],
  ["packages/link-popover/src/preview.ts", "a mention, read without depending on the mentions package"],
  ["packages/toc/src/index.ts", "`headingOf`: any heading type, with the id defineBlockIds adds"],
  ["packages/page/src/markdown/index.ts", "a heading's level, read without depending on the extensions package"],
  ["packages/review/src/diff.ts", "the id defineBlockIds adds to any block type"],
]);
rules.push({
  form: /\.attrs\.[A-Za-z_]/,
  use: "the node's reader (`attrsReader` in @editor-components/core, as `headingAttrsOf`)",
  unless: (file) => attrProbes.has(file),
});

let failed = false;
for (const file of files) {
  readFileSync(file, "utf8")
    .split("\n")
    .forEach((line, i) => {
      for (const { form, use, unless } of rules)
        if (form.test(line) && !unless?.(file)) {
          failed = true;
          console.error(`${file}:${i + 1}: written by hand\n  Use ${use}.`);
        }
    });
}
if (failed) process.exit(1);
