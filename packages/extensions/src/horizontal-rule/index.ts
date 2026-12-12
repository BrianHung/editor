import { defineInputRule, defineNodes, insertNode, union } from "@editor-components/core";
import { blockTypes } from "../block-types";
import type { Command } from "prosemirror-state";
import { InputRule } from "prosemirror-inputrules";
import { nodeType } from "../utils/schema";

/** Insert a horizontal rule at the selection. */
export const insertHorizontalRule: Command = insertNode("horizontal_rule");

/** A divider: `---` on an empty line puts one above it, the cursor staying on the line. */
export function defineHorizontalRule() {
  return union(
    defineNodes({ horizontal_rule: { group: "block", parseDOM: [{ tag: "hr" }], toDOM: () => ["hr"] } }),
    defineInputRule(
      ({ schema }) =>
        new InputRule(/^---$/, (state, _match, start, end) => {
          const $start = state.doc.resolve(start);
          const hr = nodeType(schema, "horizontal_rule");
          // Only on a line with nothing after, not in code, and where a divider may stand (not first in a list item).
          if (end < $start.end() || $start.parent.type.spec.code || !$start.node(-1).canReplaceWith($start.index(-1), $start.index(-1), hr)) return null;
          return state.tr.delete(start, end).insert($start.before(), hr.create());
        }),
    ),
    blockTypes.of({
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
