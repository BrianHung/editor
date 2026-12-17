import { Command, inputRule, markSpecs, Prec, toggleMark, union } from "@editor-components/core";
import { delimiterRules } from "../utils/delimiters";
import { markType } from "../utils/schema";
import { htmlElement, markdownRules } from "@editor-components/markdown/rules";
import { delimiterWriter } from "../utils/markdown";

/** Toggle bold on the selection: ⌘B. Move it with `toggleBold.keys(keys)`; `keysOf(state, toggleBold)` names its keys. */
export const toggleBold = Command.define({ name: "toggleBold", keys: ["Mod-b"], prec: Prec.default, fallback: toggleMark("strong") });

/** Options for `bold`. */
export interface BoldOptions {
  /**
   * What typed around text makes it bold: Markdown's `**` by default, or `*` too where a single
   * asterisk is bold, as chat apps write it (`["**", "*"]`, with `italic({ delimiters: ["_"] })`).
   */
  delimiters?: readonly string[] | undefined;
}

/** Bold (`strong`): ⌘B (`toggleBold`), and `**text**` as you type. */
export function bold({ delimiters = ["**"] }: BoldOptions = {}) {
  return union(
    markSpecs.of({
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
    }),
    toggleBold.keymap,
    inputRule.of(({ schema }) => delimiterRules(delimiters, markType(schema, "strong"))),
    bold.markdown,
  );
}

const element = htmlElement("html_strong", (tag) => tag === "strong" || tag === "b");

/** Bold as `**`, `__` or `<strong>`, whichever reads back where it opens (`delimiterWriter`). */
bold.markdown = markdownRules.of({
  marks: { strong: delimiterWriter({ delimiter: "**", underscores: "__", element: "strong" }) },
  tokens: { strong: { mark: "strong" }, html_strong: { mark: "strong" } },
  plugins: [element],
});
