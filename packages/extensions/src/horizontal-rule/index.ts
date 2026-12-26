import type { NodeSpec } from "prosemirror-model";
import { type Command, insertNode, inputRule, nodeSpecs, type Extension, isInCode } from "@editor-components/core";
import { blockType, turnInto } from "../block-types";
import { withoutMarker } from "../blocks/turn-into";
import { InputRule } from "prosemirror-inputrules";
import { nodeType } from "../utils/schema";
import { headsItem } from "../utils/structure";
import { markdownRule } from "@editor-components/markdown/rules";

const insertHorizontalRule: Command = insertNode("horizontal_rule");

/** A divider above the cursor's block, where one may stand. */
const dividerAbove: Command = (state, dispatch) => {
  const { $from } = state.selection;
  const hr = state.schema.nodes.horizontal_rule;
  if (!hr || $from.depth < 1 || !$from.node(-1).canReplaceWith($from.index(-1), $from.index(-1), hr)) return false;
  dispatch?.(state.tr.insert($from.before(), hr.create()));
  return true;
};

/** A divider above the line from any block: a list item's line leaves its list first, as "Turn into" takes it out. */
const dividerAboveLine = turnInto(dividerAbove);

// One object for every call, so adding the feature twice adds one spec.
const horizontalRuleSpecs = { horizontal_rule: { group: "block", parseDOM: [{ tag: "hr" }], toDOM: () => ["hr"] } } satisfies Record<string, NodeSpec>;

// Made once, so the feature added twice adds the same parts, which the configuration takes once.
let made: Extension | undefined;

/** A divider: `---` on an empty line puts one above it, the cursor staying on the line. */
export function horizontalRule(): Extension {
  return (made ??= [
    nodeSpecs.of(horizontalRuleSpecs),
    inputRule.compute(
      [],
      ({ schema }) =>
        new InputRule(/^---$/, (state, _match, start, end) => {
          const $start = state.doc.resolve(start);
          const hr = nodeType(schema, "horizontal_rule");
          // Only on a line with nothing after, and not in code.
          if (end < $start.end() || isInCode($start)) return null;
          // Above the line where a divider may stand. A line heading an item stands for the item, which
          // leaves its list as "Turn into" takes it out, so the divider is never an item's.
          if (!headsItem($start) && $start.node(-1).canReplaceWith($start.index(-1), $start.index(-1), hr))
            return state.tr.delete(start, end).insert($start.before(), hr.create());
          return withoutMarker(state, dividerAboveLine, start, end);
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
  ]);
}

/**
 * Dividers as `---`, and as `***` where one opens the document, where `---` would open front matter,
 * or a list's item, where `- ---` would read as one divider.
 */
horizontalRule.markdown = markdownRule.of({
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
