import type { NodeSpec } from "prosemirror-model";
import { type Command, insertNode, inputRule, nodeSpecs, union, type Extension } from "@editor-components/core";
import { isInCode } from "@editor-components/core/internal";
import { blockType } from "../block-types";
import { InputRule } from "prosemirror-inputrules";
import { nodeType } from "../utils/schema";
import { markdownRules } from "@editor-components/markdown/rules";

const insertHorizontalRule: Command = insertNode("horizontal_rule");

// One object for every call, so adding the feature twice adds one spec.
const horizontalRuleSpecs = { horizontal_rule: { group: "block", parseDOM: [{ tag: "hr" }], toDOM: () => ["hr"] } } satisfies Record<string, NodeSpec>;

// Made once, so the feature added twice adds the same parts, which the configuration takes once.
let made: Extension | undefined;

/** A divider: `---` on an empty line puts one above it, the cursor staying on the line. */
export function horizontalRule(): Extension {
  return (made ??= union(
    nodeSpecs.of(horizontalRuleSpecs),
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
    horizontalRule.markdown,
  ));
}

/**
 * Dividers as `---`, and as `***` where one opens the document, where `---` would open front matter,
 * or a list's item, where `- ---` would read as one divider.
 */
horizontalRule.markdown = markdownRules.of({
  nodes: {
    horizontal_rule: (state, node, parent, index) => {
      const opens = index === 0 && (parent.type === parent.type.schema.topNodeType || parent.type.isInGroup("flatList") || parent.type.name === "list_item");
      state.write(opens ? "***" : "---");
      state.closeBlock(node);
    },
  },
  tokens: { hr: { node: "horizontal_rule" } },
});

/** Insert a horizontal rule at the selection. */
horizontalRule.insert = insertHorizontalRule;
