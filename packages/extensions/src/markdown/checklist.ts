import { closingToken, markdownRules, type MarkdownItPlugin, type StateCore, type Token } from "@editor-components/markdown";
import { Schema } from "prosemirror-model";
import { bulletAt } from "./list";
import { checklistAttrsOf } from "@editor-components/extensions/checklist";

/** `open`, a list's opening token, for the piece of the list that starts at its `n`th item: numbered from there. */
function pieceOpen(state: StateCore, open: Token, n: number): Token {
  if (open.type !== "ordered_list_open" || n === 0) return open;
  const piece = Object.assign(new state.Token(open.type, open.tag, open.nesting), open, { attrs: open.attrs && [...open.attrs] });
  piece.attrSet("start", String(Number(open.attrGet("start") ?? 1) + n));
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
    const end = token.type === "bullet_list_open" || token.type === "ordered_list_open" ? closingToken(tokens, i) : -1;
    const close = tokens[end];
    if (!close) {
      out.push(token);
      continue;
    }
    // Each item: the tokens opening and closing it, with what is between.
    const items: Token[][] = [];
    for (let k = i + 1, to = closingToken(tokens, k); k < end; k = to + 1, to = closingToken(tokens, k)) items.push(tokens.slice(k, to + 1));
    let open: Token[] | null = null;
    let first = 0;
    const flush = () => {
      if (open) out.push(pieceOpen(state, token, first), ...open, close);
      open = null;
    };
    for (const [n, item] of items.entries()) {
      // Markdown's core rules mark a task item (`- [ ] `) on its opening token.
      const task = item[0]?.attrGet("task");
      const inline = item[2];
      if (!task || inline?.type !== "inline") {
        if (!open) first = n;
        (open ??= []).push(...item.slice(0, 1), ...rewrite(state, item.slice(1, -1)), ...item.slice(-1));
        continue;
      }
      flush();
      // The to-do takes the list's place, and its level, as markdown-it's own tokens have one.
      const todo = new state.Token("checklist_item_open", "div", 1);
      const done = new state.Token("checklist_item_close", "div", -1);
      todo.level = done.level = token.level;
      inline.level = token.level + 1;
      todo.attrs = [["checked", String(task === "checked")]];
      // The item's lines, so a reader of the lines (a stream) takes the paragraphs lifted after it as its own.
      todo.map = item[0]?.map ?? null;
      out.push(todo, inline, done, ...rewrite(state, item.slice(4, -1)));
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
  markdownRules.of({
    nodes: {
      checklist_item: (state, node, parent, index) => {
        state.write(`${bulletAt(parent, index)}[${checklistAttrsOf(node).checked ? "x" : " "}] `);
        state.renderInline(node);
        // To-dos in a row are one list, without blank lines between them.
        if (parent.maybeChild(index + 1)?.type === node.type) state.ensureNewLine();
        else state.closeBlock(node);
      },
    },
    tokens: { checklist_item: { block: "checklist_item", getAttrs: (token) => ({ checked: token.attrGet("checked") === "true" }) } },
    plugins: [taskItems],
  });
