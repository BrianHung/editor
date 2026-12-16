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

let failed = false;
for (const file of files) {
  readFileSync(file, "utf8")
    .split("\n")
    .forEach((line, i) => {
      for (const { form, use } of rules)
        if (form.test(line)) {
          failed = true;
          console.error(`${file}:${i + 1}: written by hand\n  Use ${use}.`);
        }
    });
}
if (failed) process.exit(1);
