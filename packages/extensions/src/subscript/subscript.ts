import { markSpecs, union } from "@editor-components/core";
import { htmlElement, markdownRules } from "@editor-components/markdown/rules";
import { toggleSubscript } from "./commands";

/** Subscript, `<sub>`: ⌘, and `toggleSubscript`. It and superscript exclude each other (their marks share the group `script`). */
export function subscript() {
  return union(
    markSpecs.of({ subscript: { group: "script", excludes: "script", parseDOM: [{ tag: "sub" }, { style: "vertical-align=sub" }], toDOM: () => ["sub", 0] } }),
    toggleSubscript.keymap,
    subscript.markdown,
  );
}

const element = htmlElement("html_sub", (tag) => /^(sub)$/.test(tag));

/** Subscript as `<sub>`, which Markdown has no syntax for. */
subscript.markdown = markdownRules.of({
  marks: { subscript: { open: "<sub>", close: "</sub>" } },
  tokens: { html_sub: { mark: "subscript" } },
  plugins: [element],
});
