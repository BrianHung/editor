import { defineInputRule } from "@editor-components/core";
import { InputRule } from "prosemirror-inputrules";

/** What a pair of characters becomes as you type it. */
const PAIRS: [RegExp, string][] = [
  [/->$/, "→"],
  [/<-$/, "←"],
  [/>=$/, "≥"],
  [/<=$/, "≤"],
  [/!=$/, "≠"],
];

/**
 * Arrows and signs as you type them: `->` →, `<-` ←, `>=` ≥, `<=` ≤, `!=` ≠, and `--` — once the next
 * character isn't another `-` (so `---` still makes a divider). Not in code; Backspace right after
 * takes one back.
 */
export function defineTypography() {
  return defineInputRule([
    ...PAIRS.map(([pattern, to]) => new InputRule(pattern, to, { inCodeMark: false })),
    new InputRule(/(?<!-)--([^-])$/, (state, match, start, end) => state.tr.insertText(`—${match[1]}`, start, end), { inCodeMark: false }),
  ]);
}
