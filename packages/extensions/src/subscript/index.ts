import type { MarkSpec } from "prosemirror-model";
import { Command, Prec, toggleMark, markSpecs, union, type Extension } from "@editor-components/core";
import { htmlElement, markdownRules } from "@editor-components/markdown/rules";

/** Toggle subscript on the selection, taking superscript off: ⌘,. Move it with `toggleSubscript.keys(keys)`. */
export const toggleSubscript = Command.define({ name: "toggleSubscript", keys: ["Mod-,"], prec: Prec.default, fallback: toggleMark("subscript") });

// One object for every call, so adding the feature twice adds one spec.
const subscriptSpecs = {
  subscript: { group: "script", excludes: "script", parseDOM: [{ tag: "sub" }, { style: "vertical-align=sub" }], toDOM: () => ["sub", 0] },
} satisfies Record<string, MarkSpec>;

// Made once, so the feature added twice adds the same parts, which the configuration takes once.
let made: Extension | undefined;

/** Subscript, `<sub>`: ⌘, and `toggleSubscript`. It and superscript exclude each other (their marks share the group `script`). */
export function subscript(): Extension {
  return (made ??= union(markSpecs.of(subscriptSpecs), toggleSubscript.keymap, subscript.markdown));
}

const element = htmlElement("html_sub", (tag) => /^(sub)$/.test(tag));

/** Subscript as `<sub>`, which Markdown has no syntax for. */
subscript.markdown = markdownRules.of({
  marks: { subscript: { open: "<sub>", close: "</sub>" } },
  tokens: { html_sub: { mark: "subscript" } },
  plugins: [element],
});
