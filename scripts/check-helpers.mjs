// Fails where a package or a registry item writes out by hand what core or react has a helper for, so
// each rule lives once and a reader learns one name for it. Core itself defines the helpers, so it is exempt.
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { attrsReads } from "./rules.ts";

const files = execFileSync("git", ["ls-files", "packages/*/src/**.ts", "packages/*/src/**.tsx", "apps/demo/registry/**.ts", "apps/demo/registry/**.tsx"], {
  encoding: "utf8",
})
  .split("\n")
  .filter((f) => /\.tsx?$/.test(f) && !f.startsWith("packages/core/"));

const inRegistry = (file) => file.startsWith("apps/demo/registry/");

/** Each hand-written form, and the helper that says it; in the registry's items too where `registry` says so. */
const rules = [
  { form: /["']addToHistory["']/, use: "skipHistory(tr) or skipsHistory(tr) from @editor-components/core" },
  {
    form: /(get|set)Meta\(\s*["']composition["']/,
    use: "imeCompositionOf(tr) for an IME's text, from @editor-components/core (internal), or history.isolate for an undo step: the view owns the meta",
    // A suggestion recording an IME's text carries on the view's meta, so the history keeps it in that composition's event.
    unless: (file) => file === "packages/review/src/suggest.ts",
    registry: true,
  },
  {
    form: /setMeta\(\s*["']appendedTransaction["']/,
    use: "an appendTransaction, whose transactions prosemirror-history keeps in their root's undo step: ProseMirror owns the meta",
    registry: true,
  },
  { form: /\.deletedAfter\b/, use: "mapPos(pos, mapping) or mapPosOrNull from @editor-components/core" },
  { form: /as unknown as \{ meta\b/, use: "copyMeta(from, to) from @editor-components/core/binding" },
  // The registry's components are the app's own and draw in a browser; on a server React 19 skips a
  // layout effect silently and React 18 warns only in development, so they use React's.
  {
    form: /\buseLayoutEffect\b/,
    use: "useIsomorphicLayoutEffect from @editor-components/react-internal, which a server renders without React 18's warning",
    unless: (file) => file === "packages/react-internal/src/hooks.ts",
  },
  { form: /\/Mac\|iP/, use: "prosemirror-keymap's own `Mod`, or a named command, rather than a test of the platform" },
  {
    form: /\bview\??\.editable\b/,
    use: "mode.isEditable(view.state) from @editor-components/core: the view stays editable in every mode, for the caret, and the mode says whether the person may change the document",
    registry: true,
  },
];

/**
 * Where a node's attribute is read by name rather than through the reader its specs make
 * (`attrsReader`): helpers that probe a node of any type, which may not have the attribute.
 */
const attrProbes = new Map([
  ["packages/block-ids/src/index.ts", "`blockIdOf`: the id blockIds adds to any block type"],
  ["packages/extensions/src/block-width/index.ts", "`blockWidthOf`: the layout blockWidth adds to any block type"],
  ["packages/extensions/src/text-align/index.ts", "`alignmentOf`: the alignment textAlign adds to any textblock"],
  ["packages/media/src/schema.ts", "`textAttr` and the like: a source or an upload any media block may name"],
  ["packages/mermaid/src/index.ts", "`codePreviewOf`: the preview mermaid adds to code blocks, when it is there"],
  ["packages/code-highlights/src/draw.ts", "`languageOf`: any node of code, a code block's or an equation's"],
  ["packages/table-of-contents/src/table-of-contents.ts", "`headingOf`: any heading type, with the id blockIds adds"],
  ["packages/page/src/title.ts", "a heading's level, read without depending on the extensions package"],
  ["packages/code-block/src/markdown.ts", "the preview mermaid adds to code blocks, written back without depending on the mermaid package"],
  ["packages/review/src/diff.ts", "the id blockIds adds to any block type"],
]);
let failed = false;
for (const file of files) {
  const text = readFileSync(file, "utf8");
  text.split("\n").forEach((line, i) => {
    for (const { form, use, unless, registry } of rules)
      if (form.test(line) && !unless?.(file) && (registry || !inRegistry(file))) {
        failed = true;
        console.error(`${file}:${i + 1}: written by hand\n  Use ${use}.`);
      }
  });
  if (inRegistry(file) || attrProbes.has(file)) continue;
  for (const { line, code } of attrsReads(file, text)) {
    failed = true;
    console.error(
      `${file}:${line}: \`${code.slice(0, 100)}\` reads an attribute untyped\n  Use the node's reader (\`attrsReader\` in @editor-components/core, as \`headingAttrsOf\`).`,
    );
  }
}
if (failed) process.exit(1);
