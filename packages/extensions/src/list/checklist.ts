import { type Command, enter, inputRule, isActive, nodeSpecs, plugin, setBlockType, type Extension, isDOMElement, mode } from "@editor-components/core";
import { Schema, type NodeSpec } from "prosemirror-model";
import { blockType } from "../blocks/types";
import { setBlockTypeKeepingAttrs, turnInto, turnIntoRule } from "../blocks/turn-into";
import { closingToken, markdownRule, type MarkdownItPlugin, type StateCore, type Token } from "@editor-components/markdown/rules";
import { bulletAt } from "../utils/markdown";
import { splitBlockAs } from "prosemirror-commands";
import { Plugin } from "prosemirror-state";
import { textblockRule, nodeType } from "../utils/schema";
import {
  checkboxAttrs,
  checkboxImageRule,
  checkboxName,
  isTaskChecked,
  isTaskItem,
  namedBoxes,
  taskText,
  todoShortcuts,
  toggleChecked,
  checklistAttrs,
  checklistAttrsOf,
} from "./task";
import { listTypes } from "./shared";

const setChecklist: Command = setBlockTypeKeepingAttrs("checklist_item");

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
const checklistMarkdown = markdownRule.of({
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

/**
 * Enter in a to-do starts the next one, unticked, over a selection too (which it deletes first); with
 * a cursor at its start, an empty one goes above and the to-do keeps its tick; on an empty to-do, it
 * ends the list (a paragraph).
 */
const continueTodo: Command = (state, dispatch) => {
  const { $from, empty } = state.selection;
  const type = state.schema.nodes.checklist_item;
  if (!type || $from.parent.type !== type) return false;
  if (empty && $from.parent.content.size === 0) return setBlockType("paragraph")(state, dispatch);
  if (empty && $from.parentOffset === 0) {
    dispatch?.(state.tr.insert($from.before(), type.create()).scrollIntoView());
    return true;
  }
  return splitBlockAs(() => ({ type, attrs: { checked: false } }))(state, dispatch);
};

/**
 * Pressing a to-do's box ticks it, in an editor that can be edited. It acts on mousedown and keeps
 * the default from happening, so the text keeps its focus and cursor, and a quick second press
 * (which ProseMirror would count as a double click) ticks it back.
 */
const pressToTick = () =>
  new Plugin({
    props: {
      handleDOMEvents: {
        mousedown(view, event) {
          if (!mode.isEditable(view.state) || event.button !== 0 || !isDOMElement(event.target)) return false;
          const box = event.target.closest("[data-slot=checklist-box]");
          if (!box || !view.dom.contains(box)) return false;
          // The to-do's text is its content, so a position in it resolves to the to-do.
          const text = box.parentElement?.querySelector("[data-slot=checklist-text]");
          if (!text) return false;
          const $pos = view.state.doc.resolve(view.posAtDOM(text, 0));
          const node = $pos.parent;
          if (node.type.name !== "checklist_item") return false;
          const pos = $pos.before();
          event.preventDefault();
          view.dispatch(view.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, checked: !checklistAttrsOf(node).checked }));
          return true;
        },
      },
    },
  });

// One object for every call, so adding the feature twice adds one spec.
const checklistSpecs = {
  checklist_item: {
    attrs: checklistAttrs,
    content: "inline*",
    group: "block",
    defining: true,
    parseDOM: [
      {
        tag: "div[data-node=checklist-item]",
        contentElement: (dom) => dom.querySelector("[data-slot=checklist-text]") ?? dom,
        getAttrs: (dom) => ({ checked: dom.dataset.checked === "true" }),
      },
      // A to-do list item from elsewhere: GitHub's, Markdown's, Notion's or Google Docs'. Its list
      // is only a wrapper (see `list`), so the to-do stands on its own.
      { tag: "li", priority: 60, getAttrs: (dom) => isTaskItem(dom) && { checked: isTaskChecked(dom) }, contentElement: taskText },
      checkboxImageRule,
    ],
    toDOM: (node) => [
      "div",
      { "data-node": "checklist-item", "data-checked": String(checklistAttrsOf(node).checked) },
      ["span", { ...checkboxAttrs(checklistAttrsOf(node).checked, checkboxName), contenteditable: "false" }],
      ["div", { "data-slot": "checklist-text" }, 0],
    ],
  },
} satisfies Record<string, NodeSpec>;

/** `[] ` or `[x] `, and the to-do it makes. */
const todoPattern = /^\[( |x|X)?\]\s$/;
const todoAttrs = (m: RegExpMatchArray) => ({ checked: m[1] === "x" || m[1] === "X" });

// Made once, so the feature added twice adds the same parts, which the configuration takes once.
let made: Extension | undefined;

/**
 * To-dos: `[] ` (or `[x] `) as you type, Enter continues them and ends them on an
 * empty one, ⌘Enter ticks, and a click on the box ticks. Each is a block of its own, not a list.
 */
export function checklist(): Extension {
  return (made ??= [
    nodeSpecs.of(checklistSpecs),
    enter.handler.of(continueTodo),
    toggleChecked.keyBinding,
    todoShortcuts,
    inputRule.compute([], ({ schema }) => textblockRule(todoPattern, nodeType(schema, "checklist_item"), todoAttrs)),
    turnIntoRule(todoPattern, (m) => turnInto(setBlockTypeKeepingAttrs("checklist_item", todoAttrs(m)))),
    plugin.of(pressToTick()),
    namedBoxes("checklist_item"),
    blockType.of({
      ...listTypes.task,
      group: "list",
      node: "checklist_item",
      turnInto: turnInto(setChecklist),
      active: (state) => isActive(state, "checklist_item"),
    }),
    checklist.markdown,
  ]);
}

/** To-dos as GitHub's task list items, `- [ ] ` and `- [x] `. */
checklist.markdown = checklistMarkdown;

/** Whether a to-do is `checked`. */
checklist.attrsOf = checklistAttrsOf;

/** Tick or untick the to-do whose first line holds the cursor: ⌘Enter. */
checklist.toggleChecked = toggleChecked;

/** Make the selected textblocks to-dos. */
checklist.set = setChecklist;
