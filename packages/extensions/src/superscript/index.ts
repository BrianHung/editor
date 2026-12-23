import type { MarkSpec } from "prosemirror-model";
import { Command, Prec, toggleMark, markSpecs, union, type Extension } from "@editor-components/core";
import { htmlElement, markdownRule } from "@editor-components/markdown/rules";

const toggleSuperscript = Command.define({ name: "toggleSuperscript", keys: ["Mod-."], prec: Prec.default, fallback: toggleMark("superscript") });

// One object for every call, so adding the feature twice adds one spec.
const superscriptSpecs = {
  superscript: { group: "script", excludes: "script", parseDOM: [{ tag: "sup" }, { style: "vertical-align=super" }], toDOM: () => ["sup", 0] },
} satisfies Record<string, MarkSpec>;

// Made once, so the feature added twice adds the same parts, which the configuration takes once.
let made: Extension | undefined;

/** Superscript, `<sup>`: ⌘. and `superscript.toggle`. It and subscript exclude each other (their marks share the group `script`). */
export function superscript(): Extension {
  return (made ??= union(markSpecs.of(superscriptSpecs), toggleSuperscript.keyBinding, superscript.markdown));
}

const element = htmlElement("html_sup", (tag) => /^(sup)$/.test(tag));

/** Superscript as `<sup>`, which Markdown has no syntax for. */
superscript.markdown = markdownRule.of({
  marks: { superscript: { open: "<sup>", close: "</sup>" } },
  tokens: { html_sup: { mark: "superscript" } },
  plugins: [element],
});

/** Toggle superscript on the selection, taking subscript off: ⌘.. Move it with `superscript.toggle.keys(keys)`. */
superscript.toggle = toggleSuperscript;
