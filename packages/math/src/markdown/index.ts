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
        state.text(`$${node.attrs.latex.trim()}$`, false);
      },
      math_block: (state, node) => {
        state.write(`$$\n${node.attrs.latex.trim()}\n$$`);
        state.closeBlock(node);
      },
    },
    tokens: {
      math_inline: { node: "math_inline", getAttrs: (token) => ({ latex: token.content.trim() }) },
      math_block: { node: "math_block", getAttrs: (token) => ({ latex: token.content.trim() }) },
    },
    plugins: [(md) => md.use(tex, { render: (content) => content })],
    escape: /\$/,
  });
