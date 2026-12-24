import type { MarkSpec } from "prosemirror-model";
import { Command, markItem, Prec, toggleMark, inputRule, markSpecs, union, type Extension, sameFor } from "@editor-components/core";
import { delimiterRules, markType } from "../utils/schema";
import { htmlElement, markdownRule } from "@editor-components/markdown/rules";
import { delimiterWriter } from "../utils/markdown";

const toggleItalic = Command.define({ name: "toggleItalic", keys: ["Mod-i"], prec: Prec.default, fallback: toggleMark("em") });

/** Options for `italic`. */
export interface ItalicOptions {
  /** What typed around text makes it italic: `*` and `_` by default; `["_"]` where `*` is bold (`bold`'s `delimiters`). */
  delimiters?: readonly string[] | undefined;
}

// One object for every call, so adding the feature twice adds one spec.
const italicSpecs = {
  em: {
    parseDOM: [{ tag: "i" }, { tag: "em" }, { style: "font-style=italic" }, { style: "font-style=normal", clearMark: (m) => m.type.name === "em" }],
    toDOM: () => ["em", 0],
  },
} satisfies Record<string, MarkSpec>;

/** The default delimiters, one array, so the feature added twice is given the same options. */
const ITALIC_DELIMITERS: readonly string[] = ["*", "_"];

// Made once for each set of options, so the feature added twice adds the same parts.
const italicParts = sameFor(
  (delimiters: Exclude<ItalicOptions["delimiters"], undefined>): Extension =>
    union(
      markSpecs.of(italicSpecs),
      toggleItalic.keyBinding,
      inputRule.compute([], ({ schema }) => delimiterRules(delimiters, markType(schema, "em"))),
      italic.markdown,
    ),
);

/** Italic (`em`): ⌘I (`italic.toggle`), and `*text*` or `_text_` as you type. */
export function italic({ delimiters = ITALIC_DELIMITERS }: ItalicOptions = {}): Extension {
  return italicParts(delimiters);
}

const element = htmlElement("html_em", (tag) => tag === "em" || tag === "i");

/** Italic as `*`, `_` or `<em>`, whichever reads back where it opens (`delimiterWriter`). */
italic.markdown = markdownRule.of({
  marks: { em: delimiterWriter({ delimiter: "*", underscores: "_", element: "em" }) },
  tokens: { em: { mark: "em" }, html_em: { mark: "em" } },
  plugins: [element],
});

/** Toggle italic on the selection: ⌘I. Move it with `italic.toggle.keys(keys)`. */
italic.toggle = toggleItalic;

/** Italic as a menu item (`markItem`): what a toolbar, a menu or a palette offers for it, on while the selection is italic. */
italic.item = markItem("em", { name: "italic", label: "Italic", icon: "italic", run: toggleItalic, keys: toggleItalic });
