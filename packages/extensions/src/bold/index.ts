import type { MarkSpec } from "prosemirror-model";
import { Command, markItem, Prec, toggleMark, inputRule, markSpecs, union, type Extension, sameFor } from "@editor-components/core";
import { delimiterRules, markType } from "../utils/schema";
import { htmlElement, markdownRule } from "@editor-components/markdown/rules";
import { delimiterWriter } from "../utils/markdown";

const toggleBold = Command.define({ name: "toggleBold", keys: ["Mod-b"], prec: Prec.default, fallback: toggleMark("strong") });

/** Options for `bold`. */
export interface BoldOptions {
  /**
   * What typed around text makes it bold: Markdown's `**` by default, or `*` too where a single
   * asterisk is bold, as chat apps write it (`["**", "*"]`, with `italic({ delimiters: ["_"] })`).
   */
  delimiters?: readonly string[] | undefined;
}

// One object for every call, so adding the feature twice adds one spec.
const boldSpecs = {
  strong: {
    parseDOM: [
      { tag: "strong" },
      // Google Docs wraps everything in a normal-weight <b>.
      { tag: "b", getAttrs: (node) => node.style.fontWeight !== "normal" && null },
      { style: "font-weight=400", clearMark: (m) => m.type.name === "strong" },
      { style: "font-weight", getAttrs: (value) => /^(bold(er)?|[5-9]\d{2,})$/.test(value) && null },
    ],
    toDOM: () => ["strong", 0],
  },
} satisfies Record<string, MarkSpec>;

/** The default delimiters, one array, so the feature added twice is given the same options. */
const BOLD_DELIMITERS: readonly string[] = ["**"];

// Made once for each set of options, so the feature added twice adds the same parts.
const boldParts = sameFor(
  (delimiters: Exclude<BoldOptions["delimiters"], undefined>): Extension =>
    union(
      markSpecs.of(boldSpecs),
      toggleBold.keyBinding,
      inputRule.compute([], ({ schema }) => delimiterRules(delimiters, markType(schema, "strong"))),
      bold.markdown,
    ),
);

/** Bold (`strong`): ⌘B (`bold.toggle`), and `**text**` as you type. */
export function bold({ delimiters = BOLD_DELIMITERS }: BoldOptions = {}): Extension {
  return boldParts(delimiters);
}

const element = htmlElement("html_strong", (tag) => tag === "strong" || tag === "b");

/** Bold as `**`, `__` or `<strong>`, whichever reads back where it opens (`delimiterWriter`). */
bold.markdown = markdownRule.of({
  marks: { strong: delimiterWriter({ delimiter: "**", underscores: "__", element: "strong" }) },
  tokens: { strong: { mark: "strong" }, html_strong: { mark: "strong" } },
  plugins: [element],
});

/** Toggle bold on the selection: ⌘B. Move it with `bold.toggle.keys(keys)`; `keysOf(state, bold.toggle)` names its keys. */
bold.toggle = toggleBold;

/** Bold as a menu item (`markItem`): what a toolbar, a menu or a palette offers for it, on while the selection is bold. */
bold.item = markItem("strong", { name: "bold", label: "Bold", icon: "bold", run: toggleBold, keys: toggleBold });
