import { markdownRules } from "@editor-components/markdown";

/**
 * Dividers as `---`, and as `***` where one opens the document, where `---` would open front matter,
 * or a list's item, where `- ---` would read as one divider.
 */
export const defineHorizontalRuleMarkdown = () =>
  markdownRules.of({
    nodes: {
      horizontal_rule: (state, node, parent, index) => {
        const opens = index === 0 && (parent.type === parent.type.schema.topNodeType || parent.type.isInGroup("flatList") || parent.type.name === "list_item");
        state.write(opens ? "***" : "---");
        state.closeBlock(node);
      },
    },
    tokens: { hr: { node: "horizontal_rule" } },
  });
