import { defineMarkdown, type MarkdownItPlugin, type StateCore, type Token } from "@editor-components/markdown";
import { Schema } from "prosemirror-model";
import { bulletAt } from "./list";

/** The index of the token closing the one at `open`. */
function closing(tokens: readonly Token[], open: number): number {
  const level = tokens[open]?.level;
  const end = tokens.findIndex((token, i) => i > open && token.level === level && token.nesting === -1);
  return end < 0 ? tokens.length - 1 : end;
}

/** The checkbox GitHub's task list syntax (`- [ ] `) put first in the item starting at `item`, if it has one. */
const checkboxOf = (tokens: readonly Token[], item: number) => {
  const first = tokens[item + 2]?.children?.[0];
  return tokens[item + 1]?.type === "paragraph_open" && first?.type === "checkbox_input" ? first : null;
};

/** `open`, a list's opening token, for the piece of the list that starts at its `n`th item: numbered from there. */
function pieceOpen(state: StateCore, open: Token, n: number): Token {
  if (open.type !== "ordered_list_open" || n === 0) return open;
  const piece = Object.assign(new state.Token(open.type, open.tag, open.nesting), open, { attrs: open.attrs && [...open.attrs] });
  piece.attrSet("start", String((Number(open.attrGet("start")) || 1) + n));
  return piece;
}

/**
 * A to-do is a block, not a list item: task list items come out of their list as to-dos, the list
 * split around them, and what was nested under one follows it. A numbered list's pieces keep their
 * numbers, the to-dos between them counted.
 */
function rewrite(state: StateCore, tokens: Token[]): Token[] {
  const out: Token[] = [];
  for (let i = 0, token: Token | undefined; (token = tokens[i]); i++) {
    const end = token.type === "bullet_list_open" || token.type === "ordered_list_open" ? closing(tokens, i) : -1;
    const close = tokens[end];
    if (!close) {
      out.push(token);
      continue;
    }
    // Each item: the tokens opening and closing it, with what is between.
    const items: Token[][] = [];
    for (let k = i + 1, to = closing(tokens, k); k < end; k = to + 1, to = closing(tokens, k)) items.push(tokens.slice(k, to + 1));
    let open: Token[] | null = null;
    let first = 0;
    const flush = () => {
      if (open) out.push(pieceOpen(state, token, first), ...open, close);
      open = null;
    };
    for (const [n, item] of items.entries()) {
      const box = checkboxOf(item, 0);
      const inline = item[2];
      if (!box || !inline?.children) {
        if (!open) first = n;
        (open ??= []).push(...item.slice(0, 1), ...rewrite(state, item.slice(1, -1)), ...item.slice(-1));
        continue;
      }
      flush();
      const todo = new state.Token("checklist_item_open", "div", 1);
      todo.attrs = [["checked", box.attrGet("checked") === null ? "false" : "true"]];
      inline.children = inline.children.slice(1);
      out.push(todo, inline, new state.Token("checklist_item_close", "div", -1), ...rewrite(state, item.slice(4, -1)));
    }
    flush();
    i = end;
  }
  return out;
}

const taskItems: MarkdownItPlugin = (md) => {
  md.core.ruler.push("checklist_items", (state) => {
    // A schema without to-do blocks keeps task items in their list (a flat list's to-dos).
    const schema: unknown = state.env.schema;
    if (schema instanceof Schema && !schema.nodes.checklist_item) return;
    state.tokens = rewrite(state, state.tokens);
  });
};

/** To-dos as GitHub's task list items, `- [ ] ` and `- [x] `, one per line. */
export const defineChecklistMarkdown = () =>
  defineMarkdown({
    nodes: {
      checklist_item: (state, node, parent, index) => {
        state.write(`${bulletAt(parent, index)}[${node.attrs.checked ? "x" : " "}] `);
        state.renderInline(node);
        // To-dos in a row are one list, without blank lines between them.
        if (parent.maybeChild(index + 1)?.type === node.type) state.ensureNewLine();
        else state.closeBlock(node);
      },
    },
    tokens: { checklist_item: { block: "checklist_item", getAttrs: (token) => ({ checked: token.attrGet("checked") === "true" }) } },
    plugins: [taskItems],
  });
