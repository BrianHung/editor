import { defineMarkdown } from "@editor-components/markdown";

/** Dividers as `---`, and as `***` where one opens the document: `---` there would open front matter. */
export const defineHorizontalRuleMarkdown = () =>
  defineMarkdown({
    nodes: {
      horizontal_rule: (state, node, parent, index) => {
        state.write(index === 0 && parent.type === parent.type.schema.topNodeType ? "***" : "---");
        state.closeBlock(node);
      },
    },
    tokens: { hr: { node: "horizontal_rule" } },
  });
