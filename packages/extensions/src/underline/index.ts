import type { MarkSpec } from "prosemirror-model";
import { Command, Prec, toggleMark, markSpecs, union, type Extension } from "@editor-components/core";
import { htmlElement, markdownRules } from "@editor-components/markdown/rules";

/** Toggle underline on the selection: ⌘U. Move it with `toggleUnderline.keys(keys)`. */
export const toggleUnderline = Command.define({ name: "toggleUnderline", keys: ["Mod-u"], prec: Prec.default, fallback: toggleMark("underline") });

// One object for every call, so adding the feature twice adds one spec.
const underlineSpecs = {
  underline: {
    parseDOM: [{ tag: "u" }, { style: "text-decoration", consuming: false, getAttrs: (value) => value.split(/\s+/).includes("underline") && null }],
    toDOM: () => ["u", 0],
  },
} satisfies Record<string, MarkSpec>;

// Made once, so the feature added twice adds the same parts, which the configuration takes once.
let made: Extension | undefined;

/** Underline: ⌘U and `toggleUnderline`. */
export function underline(): Extension {
  return (made ??= union(markSpecs.of(underlineSpecs), toggleUnderline.keymap, underline.markdown));
}

const element = htmlElement("html_u", (tag) => /^(u|ins)$/.test(tag));

/** Underline as `<u>`, which Markdown has no syntax for. */
underline.markdown = markdownRules.of({ marks: { underline: { open: "<u>", close: "</u>" } }, tokens: { html_u: { mark: "underline" } }, plugins: [element] });
