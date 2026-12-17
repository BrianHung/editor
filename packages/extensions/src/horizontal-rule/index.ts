import { type Command, inputRule, insertNode, nodeSpecs, union } from "@editor-components/core";
import { isInCode } from "@editor-components/core/internal";
import { blockType } from "../block-types";

import { InputRule } from "prosemirror-inputrules";
import { nodeType } from "../utils/schema";

/** Insert a horizontal rule at the selection. */
export const insertHorizontalRule: Command = insertNode("horizontal_rule");

/** A divider: `---` on an empty line puts one above it, the cursor staying on the line. */
export function horizontalRule() {
  return union(
    nodeSpecs.of({ horizontal_rule: { group: "block", parseDOM: [{ tag: "hr" }], toDOM: () => ["hr"] } }),
    inputRule.of(
      ({ schema }) =>
        new InputRule(/^---$/, (state, _match, start, end) => {
          const $start = state.doc.resolve(start);
          const hr = nodeType(schema, "horizontal_rule");
          // Only on a line with nothing after, not in code, and where a divider may stand (not first in a list item).
          if (end < $start.end() || isInCode($start) || !$start.node(-1).canReplaceWith($start.index(-1), $start.index(-1), hr)) return null;
          return state.tr.delete(start, end).insert($start.before(), hr.create());
        }),
    ),
    blockType.of({
      id: "divider",
      title: "Divider",
      description: "Visually divide blocks.",
      group: "block",
      keywords: ["hr", "rule", "line"],
      icon: "divider",
      markdown: "---",
      node: "horizontal_rule",
      insert: insertHorizontalRule,
    }),
  );
}
