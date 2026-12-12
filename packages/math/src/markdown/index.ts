import { defineMarkdown, htmlElement, htmlTag, type MarkdownItPlugin } from "@editor-components/markdown";
import { tex } from "@mdit/plugin-tex";
import type { Node } from "prosemirror-model";

/** `<span data-node="math_inline">`, read back as the equation it writes where `$x$` wouldn't read as one. */
const element = htmlElement("html_math_inline", (tag, attrs) => tag === "span" && attrs["data-node"] === "math_inline", { atom: true });

/** ```` ```math ```` reads as a block equation, as GitHub shows it. */
const mathFence: MarkdownItPlugin = (md) => {
  md.core.ruler.push("math_fence", (state) => {
    for (const token of state.tokens) if (token.type === "fence" && token.info.trim() === "math") token.type = "math_block";
  });
};

/**
 * Whether `$tex$` reads back as the equation at `index` of `parent`: @mdit/plugin-tex wants no
 * letter, digit or `$` against the dollars outside (another equation's included), and no `$`
 * inside but an escaped one.
 */
function dollarsRead(tex: string, parent: Node, index: number): boolean {
  const against = (node: Node | null, text: RegExp) => !!node && (node.isText ? text.test(node.text ?? "") : node.type === parent.child(index).type);
  return !against(parent.maybeChild(index - 1), /[\w$]$/) && !against(parent.maybeChild(index + 1), /^[\w$]/) && !/(?:^|[^\\])(?:\\\\)*\$|\\$/.test(tex);
}

/**
 * Equations as TeX between dollars, as GitHub writes them: `$x^2$` in a line, and `$$` on the
 * lines above and below one on its own. A `$` in text is escaped (`\$`), so it isn't read back as
 * math. An equation in a line that dollars there wouldn't read back (`US$x$`) is its HTML, and a
 * block with a line ending in `$$` a ```` ```math ```` fence.
 */
export const defineMathMarkdown = () =>
  defineMarkdown({
    nodes: {
      math_inline: (state, node, parent, index) => {
        // An empty equation has nothing to write: `$$` would read back as text.
        const tex = node.textContent.trim();
        if (!tex) return;
        if (dollarsRead(tex, parent, index)) state.text(`$${tex}$`, false);
        else state.text(`${htmlTag("span", { "data-node": "math_inline" })}${state.esc(tex)}</span>`, false);
      },
      // The fences with `write` and the source with `text`, as prosemirror-markdown's `code_block`:
      // inside a quote or a list, each line of the source gets the quote's `> ` or the item's indent.
      math_block: (state, node) => {
        const source = node.textContent.trim();
        const fence = /\$\$[ \t]*$/m.test(source) ? "`".repeat(Math.max(3, ...[...source.matchAll(/`{3,}/g)].map((m) => m[0].length + 1))) : null;
        state.write(fence ? `${fence}math\n` : "$$\n");
        state.text(source, false);
        state.write("\n");
        state.write(fence ?? "$$");
        state.closeBlock(node);
      },
    },
    tokens: {
      // The TeX is the node's text: open the node, add the token's content, close it.
      math_inline: { block: "math_inline", noCloseToken: true },
      html_math_inline: { block: "math_inline", noCloseToken: true },
      math_block: { block: "math_block", noCloseToken: true },
    },
    plugins: [(md) => md.use(tex, { render: (content) => content }), element, mathFence],
    escape: /\$/,
  });
