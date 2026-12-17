import { Command, inputRule, markSpecs, Prec, toggleMark, union } from "@editor-components/core";
import { delimiterRules } from "../utils/delimiters";
import { markType } from "../utils/schema";
import { htmlElement, markdownRules } from "@editor-components/markdown/rules";
import { delimiterWriter } from "../utils/markdown";

/** Toggle strikethrough on the selection: ⌘⇧S or ⌘⇧X. Move it with `toggleStrike.keys(keys)`. */
export const toggleStrike = Command.define({
  name: "toggleStrike",
  keys: ["Mod-Shift-s", "Mod-Shift-x"],
  prec: Prec.default,
  fallback: toggleMark("strike"),
});

/** Strikethrough: ⌘⇧S or ⌘⇧X (`toggleStrike`), and `~~text~~` or `~text~` as you type. */
export function strike() {
  return union(
    markSpecs.of({
      strike: {
        parseDOM: [
          { tag: "s" },
          { tag: "del" },
          { tag: "strike" },
          { style: "text-decoration", consuming: false, getAttrs: (value) => value.split(/\s+/).includes("line-through") && null },
        ],
        toDOM: () => ["s", 0],
      },
    }),
    toggleStrike.keymap,
    inputRule.of(({ schema }) => delimiterRules(["~~", "~"], markType(schema, "strike"))),
    strike.markdown,
  );
}

const element = htmlElement("html_s", (tag) => /^(s|del|strike)$/.test(tag));

/** Strikethrough as GitHub's `~~`, or `<s>` where that wouldn't read back (`delimiterWriter`). */
strike.markdown = markdownRules.of({
  marks: { strike: delimiterWriter({ delimiter: "~~", element: "s" }) },
  tokens: { s: { mark: "strike" }, html_s: { mark: "strike" } },
  plugins: [element],
});
