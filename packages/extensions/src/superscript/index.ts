import { Command, markSpecs, Prec, toggleMark, union } from "@editor-components/core";
import { htmlElement, markdownRules } from "@editor-components/markdown/rules";

/** Toggle superscript on the selection, taking subscript off: ⌘.. Move it with `toggleSuperscript.keys(keys)`. */
export const toggleSuperscript = Command.define({ name: "toggleSuperscript", keys: ["Mod-."], prec: Prec.default, fallback: toggleMark("superscript") });

/** Superscript, `<sup>`: ⌘. and `toggleSuperscript`. It and subscript exclude each other (their marks share the group `script`). */
export function superscript() {
  return union(
    markSpecs.of({
      superscript: { group: "script", excludes: "script", parseDOM: [{ tag: "sup" }, { style: "vertical-align=super" }], toDOM: () => ["sup", 0] },
    }),
    toggleSuperscript.keymap,
    superscript.markdown,
  );
}

const element = htmlElement("html_sup", (tag) => /^(sup)$/.test(tag));

/** Superscript as `<sup>`, which Markdown has no syntax for. */
superscript.markdown = markdownRules.of({
  marks: { superscript: { open: "<sup>", close: "</sup>" } },
  tokens: { html_sup: { mark: "superscript" } },
  plugins: [element],
});
