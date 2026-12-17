import { Command, markSpecs, Prec, toggleMark, union } from "@editor-components/core";
import { htmlElement, markdownRules } from "@editor-components/markdown/rules";

/** Toggle underline on the selection: ⌘U. Move it with `toggleUnderline.keys(keys)`. */
export const toggleUnderline = Command.define({ name: "toggleUnderline", keys: ["Mod-u"], prec: Prec.default, fallback: toggleMark("underline") });

/** Underline: ⌘U and `toggleUnderline`. */
export function underline() {
  return union(
    markSpecs.of({
      underline: {
        parseDOM: [{ tag: "u" }, { style: "text-decoration", consuming: false, getAttrs: (value) => value.split(/\s+/).includes("underline") && null }],
        toDOM: () => ["u", 0],
      },
    }),
    toggleUnderline.keymap,
    underline.markdown,
  );
}

const element = htmlElement("html_u", (tag) => /^(u|ins)$/.test(tag));

/** Underline as `<u>`, which Markdown has no syntax for. */
underline.markdown = markdownRules.of({ marks: { underline: { open: "<u>", close: "</u>" } }, tokens: { html_u: { mark: "underline" } }, plugins: [element] });
