import { markSpecs, union } from "@editor-components/core";
import { htmlElement, markdownRules } from "@editor-components/markdown/rules";
import { toggleSuperscript } from "./commands";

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
