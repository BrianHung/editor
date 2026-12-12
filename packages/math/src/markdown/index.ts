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
        // An empty equation has nothing to write: `$$` would read back as text.
        const tex = node.textContent.trim();
        if (tex) state.text(`$${tex}$`, false);
      },
      // The fences with `write` and the source with `text`, as prosemirror-markdown's `code_block`:
      // inside a quote or a list, each line of the source gets the quote's `> ` or the item's indent.
      math_block: (state, node) => {
        state.write("$$\n");
        state.text(node.textContent.trim(), false);
        state.write("\n");
        state.write("$$");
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
