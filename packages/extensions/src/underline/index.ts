import type { MarkSpec } from "prosemirror-model";
import { Command, markItem, Prec, toggleMark, markSpecs, union, type Extension } from "@editor-components/core";
import { htmlElement, markdownRule } from "@editor-components/markdown/rules";

const toggleUnderline = Command.define({ name: "toggleUnderline", keys: ["Mod-u"], prec: Prec.default, fallback: toggleMark("underline") });

// One object for every call, so adding the feature twice adds one spec.
const underlineSpecs = {
  underline: {
    parseDOM: [{ tag: "u" }, { style: "text-decoration", consuming: false, getAttrs: (value) => value.split(/\s+/).includes("underline") && null }],
    toDOM: () => ["u", 0],
  },
} satisfies Record<string, MarkSpec>;

// Made once, so the feature added twice adds the same parts, which the configuration takes once.
let made: Extension | undefined;

/** Underline: ⌘U and `underline.toggle`. */
export function underline(): Extension {
  return (made ??= union(markSpecs.of(underlineSpecs), toggleUnderline.keyBinding, underline.markdown));
}

const element = htmlElement("html_u", (tag) => /^(u|ins)$/.test(tag));

/** Underline as `<u>`, which Markdown has no syntax for. */
underline.markdown = markdownRule.of({ marks: { underline: { open: "<u>", close: "</u>" } }, tokens: { html_u: { mark: "underline" } }, plugins: [element] });

/** Toggle underline on the selection: ⌘U. Move it with `underline.toggle.keys(keys)`. */
underline.toggle = toggleUnderline;

/** Underline as a menu item (`markItem`): what a toolbar, a menu or a palette offers for it, on while the selection is underline. */
underline.item = markItem("underline", { name: "underline", label: "Underline", icon: "underline", run: toggleUnderline, keys: toggleUnderline });
