import { defineMarkdown } from "@editor-components/markdown";

/** Dividers as `---`. */
export const defineHorizontalRuleMarkdown = () =>
  defineMarkdown({
    nodes: {
      horizontal_rule: (state, node) => {
        state.write("---");
        state.closeBlock(node);
      },
    },
    tokens: { hr: { node: "horizontal_rule" } },
  });
