import { defineMarkdown } from "@editor-components/markdown";
import { tex } from "@mdit/plugin-tex";

/**
 * Equations as TeX between dollars, as GitHub writes them: `$x^2$` in a line, and `$$` on the
 * lines above and below one on its own. A `$` in text is escaped (`\$`), so it isn't read back as
 * math.
 */
export const defineMathMarkdown = () =>
  defineMarkdown({
    nodes: {
      math_inline: (state, node) => {
        state.text(`$${node.textContent.trim()}$`, false);
      },
      math_block: (state, node) => {
        state.write(`$$\n${node.textContent.trim()}\n$$`);
        state.closeBlock(node);
      },
    },
    tokens: {
      // The TeX is the node's text: open the node, add the token's content, close it.
      math_inline: { block: "math_inline", noCloseToken: true },
      math_block: { block: "math_block", noCloseToken: true },
    },
    plugins: [(md) => md.use(tex, { render: (content) => content })],
    escape: /\$/,
  });
