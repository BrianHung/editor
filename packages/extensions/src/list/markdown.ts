import { defineMarkdown, type MarkdownSerializerState } from "@editor-components/markdown";
import type { Node } from "prosemirror-model";

const NESTED = new Set(["bullet_list", "ordered_list", "toggle_list", "checklist_item"]);

/**
 * Whether a list can be written without blank lines between its items: each item is one line of
 * text, with lists under it. Two paragraphs in an item need the blank line, or they read back as one.
 */
export function isTightList(list: Node): boolean {
  let tight = true;
  list.forEach((item) => {
    item.forEach((child, _, i) => {
      if (i === 0 ? !child.isTextblock : !NESTED.has(child.type.name)) tight = false;
    });
  });
  return tight;
}

/** `state.renderList`, tight when the list can be. */
export function renderList(state: MarkdownSerializerState, list: Node, delim: string, marker: (i: number) => string) {
  const options = state.options as { tightLists?: boolean };
  const was = options.tightLists;
  options.tightLists = isTightList(list);
  try {
    state.renderList(list, delim, marker);
  } finally {
    options.tightLists = was;
  }
}

/** How many lists of `node`'s type come just before it: two lists in a row alternate their markers, or they read back as one. */
function runBefore(node: Node, parent: Node, index: number): number {
  let n = 0;
  while (index - n - 1 >= 0 && parent.child(index - n - 1).type === node.type) n++;
  return n;
}

/**
 * Bulleted lists as `- `, numbered lists from their first number (`3. `). A list right after one of
 * its kind takes the other marker (`*`, `1)`), so the two stay apart.
 */
export const defineListMarkdown = () =>
  defineMarkdown({
    nodes: {
      bullet_list: (state, node, parent, index) => {
        const bullet = runBefore(node, parent, index) % 2 ? "* " : "- ";
        renderList(state, node, "  ", () => bullet);
      },
      ordered_list: (state, node, parent, index) => {
        const start: number = node.attrs.order ?? 1;
        const end = runBefore(node, parent, index) % 2 ? ") " : ". ";
        const width = String(start + node.childCount - 1).length;
        renderList(state, node, " ".repeat(width + 2), (i) => `${String(start + i).padStart(width, " ")}${end}`);
      },
      list_item: (state, node) => state.renderContent(node),
    },
    tokens: {
      bullet_list: { block: "bullet_list" },
      ordered_list: { block: "ordered_list", getAttrs: (token) => ({ order: Number(token.attrGet("start")) || 1 }) },
      list_item: { block: "list_item" },
    },
  });
