import { defineMarkdown, htmlElement } from "@editor-components/markdown";

const br = htmlElement("html_br", (tag) => tag === "br");

/**
 * Line breaks as a backslash at the end of the line, or `<br>` in a table's cell, which is one line;
 * `<br>` and two trailing spaces read as one too.
 *
 * prosemirror-markdown's own writer for this node calls `write`, which in 1.14 puts the blank line
 * closing the block before into the paragraph, and the quote's `>` twice. Inline content goes in as
 * `text(…, false)`, as the text node's writer does, and the paragraph's lines get their `>` when it ends.
 * Breaks at the end of a paragraph are left out, as there.
 */
export const defineHardBreakMarkdown = () =>
  defineMarkdown({
    nodes: {
      hard_break: (state, node, parent, index) => {
        for (let i = index + 1; i < parent.childCount; i++)
          if (parent.child(i).type !== node.type) {
            state.text(parent.type.spec.tableRole ? "<br>" : "\\\n", false);
            return;
          }
      },
    },
    tokens: { hardbreak: { node: "hard_break" }, html_br: { node: "hard_break" } },
    plugins: [br],
  });
