import { defineMarkdown, type Token } from "@editor-components/markdown";
import type { Node } from "prosemirror-model";

/** Whether markdown-it read the list opening at `i` as tight: its paragraphs hidden. */
function listIsTight(tokens: readonly Token[], i: number): boolean {
  while (++i < tokens.length) if (tokens[i]?.type !== "list_item_open") return !!tokens[i]?.hidden;
  return false;
}

/** How many lists of `node`'s type come just before it: two lists in a row alternate their markers, or they read back as one. */
function runBefore(node: Node, parent: Node, index: number): number {
  let n = 0;
  while (index - n - 1 >= 0 && parent.child(index - n - 1).type === node.type) n++;
  return n;
}

/**
 * The marker of the bulleted list or to-do at `index`. To-dos are written as bulleted items, so a
 * run of bulleted lists and to-dos alternates `-` and `*` from list to list, a row of to-dos being
 * one list, or they would read back as one loose list.
 */
export function bulletAt(parent: Node, index: number): "- " | "* " {
  let lists = 0;
  for (let i = index - 1; i >= 0; i--) {
    const name = parent.child(i).type.name;
    if (name === "bullet_list") lists++;
    else if (name !== "checklist_item") break;
    else if (parent.child(i + 1).type.name !== "checklist_item") lists++;
  }
  return lists % 2 ? "* " : "- ";
}

/**
 * Bulleted lists as `- `, numbered lists from their first number (`3. `), tight or loose as the
 * list's `tight` says. A list right after one of its kind takes the other marker (`*`, `1)`), so the
 * two stay apart.
 */
export const defineListMarkdown = () =>
  defineMarkdown({
    nodes: {
      bullet_list: (state, node, parent, index) => {
        const bullet = bulletAt(parent, index);
        state.renderList(node, "  ", () => bullet);
      },
      ordered_list: (state, node, parent, index) => {
        const start: number = node.attrs.order ?? 1;
        const end = runBefore(node, parent, index) % 2 ? ") " : ". ";
        const width = String(start + node.childCount - 1).length;
        state.renderList(node, " ".repeat(width + 2), (i) => `${String(start + i).padStart(width, " ")}${end}`);
      },
      list_item: (state, node) => state.renderContent(node),
    },
    tokens: {
      bullet_list: { block: "bullet_list", getAttrs: (_, tokens, i) => ({ tight: listIsTight(tokens, i) }) },
      ordered_list: { block: "ordered_list", getAttrs: (token, tokens, i) => ({ order: Number(token.attrGet("start")) || 1, tight: listIsTight(tokens, i) }) },
      list_item: { block: "list_item" },
    },
  });
