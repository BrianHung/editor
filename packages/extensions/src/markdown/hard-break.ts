import { markdownRules, htmlElement } from "@editor-components/markdown";
import type { Node } from "prosemirror-model";

const br = htmlElement("html_br", (tag) => tag === "br");

/** Whether `textblock` is written on one line: a table's cell, or a heading (`# …`). */
const oneLine = (textblock: Node) => !!textblock.type.spec.tableRole || textblock.type.name === "heading";

/**
 * Line breaks as a backslash at the end of the line, or `<br>` where the block is one line: a
 * table's cell, a heading. `<br>` and two trailing spaces read as one too.
 */
export const defineHardBreakMarkdown = () =>
  markdownRules.of({
    nodes: {
      hard_break: (state, node, parent, index) => {
        for (let i = index + 1; i < parent.childCount; i++)
          if (parent.child(i).type !== node.type) {
            state.text(oneLine(parent) ? "<br>" : "\\\n", false);
            return;
          }
      },
    },
    tokens: { hardbreak: { node: "hard_break" }, html_br: { node: "hard_break" } },
    plugins: [br],
  });
