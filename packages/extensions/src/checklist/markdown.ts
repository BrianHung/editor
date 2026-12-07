import { defineMarkdown, type MarkdownItPlugin, type StateCore, type Token } from "@editor-components/markdown";

/** The index of the token closing the one at `open`. */
function closing(tokens: readonly Token[], open: number): number {
  const { level } = tokens[open]!;
  for (let i = open + 1; i < tokens.length; i++) if (tokens[i]!.level === level && tokens[i]!.nesting === -1) return i;
  return tokens.length - 1;
}

/** The checkbox GitHub's task list syntax (`- [ ] `) put first in the item starting at `item`, if it has one. */
const checkboxOf = (tokens: readonly Token[], item: number) => {
  const first = tokens[item + 2]?.children?.[0];
  return tokens[item + 1]?.type === "paragraph_open" && first?.type === "checkbox_input" ? first : null;
};

/**
 * A to-do is a block, not a list item: task list items come out of their list as to-dos, the list
 * split around them, and what was nested under one follows it.
 */
function rewrite(state: StateCore, tokens: Token[]): Token[] {
  const out: Token[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;
    if (token.type !== "bullet_list_open" && token.type !== "ordered_list_open") {
      out.push(token);
      continue;
    }
    const end = closing(tokens, i);
    const items: [number, number][] = [];
    for (let k = i + 1; k < end; k = items[items.length - 1]![1] + 1) items.push([k, closing(tokens, k)]);
    let open: Token[] | null = null;
    const flush = () => {
      if (open) out.push(token, ...open, tokens[end]!);
      open = null;
    };
    for (const [from, to] of items) {
      const box = checkboxOf(tokens, from);
      if (!box) {
        (open ??= []).push(tokens[from]!, ...rewrite(state, tokens.slice(from + 1, to)), tokens[to]!);
        continue;
      }
      flush();
      const todo = new state.Token("checklist_item_open", "div", 1);
      todo.attrs = [["checked", box.attrGet("checked") === null ? "false" : "true"]];
      const inline = tokens[from + 2]!;
      inline.children = inline.children!.slice(1);
      out.push(todo, inline, new state.Token("checklist_item_close", "div", -1), ...rewrite(state, tokens.slice(from + 4, to)));
    }
    flush();
    i = end;
  }
  return out;
}

const taskItems: MarkdownItPlugin = (md) => {
  md.core.ruler.push("checklist_items", (state) => {
    state.tokens = rewrite(state, state.tokens);
  });
};

/**
 * To-dos as GitHub's task list items, `- [ ] ` and `- [x] `, one per line. A task list item read
 * from Markdown leaves its list as a to-do; what was nested under it follows it, as a to-do holds
 * only its line.
 */
export const defineChecklistMarkdown = () =>
  defineMarkdown({
    nodes: {
      checklist_item: (state, node, parent, index) => {
        state.write(`- [${node.attrs.checked ? "x" : " "}] `);
        state.renderInline(node);
        // To-dos in a row are one list, without blank lines between them.
        if (parent.maybeChild(index + 1)?.type === node.type) state.ensureNewLine();
        else state.closeBlock(node);
      },
    },
    tokens: { checklist_item: { block: "checklist_item", getAttrs: (token) => ({ checked: token.attrGet("checked") === "true" }) } },
    plugins: [taskItems],
  });
