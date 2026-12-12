import { defineMarkdown, htmlElement } from "@editor-components/markdown";

const br = htmlElement("html_br", (tag) => tag === "br");

/**
 * Line breaks as a backslash at the end of the line, or `<br>` in a table's cell. `<br>` and two
 * trailing spaces read as one too.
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
