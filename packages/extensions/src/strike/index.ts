import type { MarkSpec } from "prosemirror-model";
import { Command, markItem, Prec, toggleMark, inputRule, markSpecs, union, type Extension } from "@editor-components/core";
import { delimiterRules, markType } from "../utils/schema";
import { htmlElement, markdownRule } from "@editor-components/markdown/rules";
import { delimiterWriter } from "../utils/markdown";

const toggleStrike = Command.define({
  name: "toggleStrike",
  keys: ["Mod-Shift-s", "Mod-Shift-x"],
  prec: Prec.default,
  fallback: toggleMark("strike"),
});

// One object for every call, so adding the feature twice adds one spec.
const strikeSpecs = {
  strike: {
    parseDOM: [
      { tag: "s" },
      { tag: "del" },
      { tag: "strike" },
      { style: "text-decoration", consuming: false, getAttrs: (value) => value.split(/\s+/).includes("line-through") && null },
    ],
    toDOM: () => ["s", 0],
  },
} satisfies Record<string, MarkSpec>;

// Made once, so the feature added twice adds the same parts, which the configuration takes once.
let made: Extension | undefined;

/** Strikethrough: ⌘⇧S or ⌘⇧X (`strike.toggle`), and `~~text~~` or `~text~` as you type. */
export function strike(): Extension {
  return (made ??= union(
    markSpecs.of(strikeSpecs),
    toggleStrike.keyBinding,
    inputRule.compute([], ({ schema }) => delimiterRules(["~~", "~"], markType(schema, "strike"))),
    strike.markdown,
  ));
}

const element = htmlElement("html_s", (tag) => /^(s|del|strike)$/.test(tag));

/** Strikethrough as GitHub's `~~`, or `<s>` where that wouldn't read back (`delimiterWriter`). */
strike.markdown = markdownRule.of({
  marks: { strike: delimiterWriter({ delimiter: "~~", element: "s" }) },
  tokens: { s: { mark: "strike" }, html_s: { mark: "strike" } },
  plugins: [element],
});

/** Toggle strikethrough on the selection: ⌘⇧S or ⌘⇧X. Move it with `strike.toggle.keys(keys)`. */
strike.toggle = toggleStrike;

/** Strikethrough as a menu item (`markItem`): what a toolbar, a menu or a palette offers for it, on while the selection is strikethrough. */
strike.item = markItem("strike", { name: "strike", label: "Strikethrough", icon: "strikethrough", run: toggleStrike, keys: toggleStrike });
