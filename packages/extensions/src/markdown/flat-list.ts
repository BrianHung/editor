import { defineMarkdown, type MarkdownItPlugin, type MarkdownSerializerState, type StateCore, type Token, writeContainer } from "@editor-components/markdown";
import { type Node, Schema } from "prosemirror-model";
import { toggles } from "./toggle-list";

/** Whether `node` is a flat list's item. */
const isItem = (node: Node | null | undefined): node is Node => !!node?.type.isInGroup("flatList");

/**
 * Which items Markdown writes as one list: numbered items together, toggles together (in a
 * container), and bullets with to-dos, which share `- `.
 */
const runOf = (node: Node) => (node.attrs.kind === "ordered" ? "ordered" : node.attrs.kind === "toggle" ? "toggle" : "bullet");

/** The run of items that starts at `index` in `parent`. */
function run(parent: Node, index: number): Node[] {
  const first = parent.child(index);
  const items = [first];
  for (let i = index + 1; i < parent.childCount; i++) {
    const next = parent.child(i);
    if (!isItem(next) || runOf(next) !== runOf(first)) break;
    items.push(next);
  }
  return items;
}

/** A run's markers, by item, and how far its items' blocks are indented under them. */
function markersOf(items: readonly Node[]): { marker: (i: number) => string; indent: number } {
  const first = items[0];
  if (first?.attrs.kind === "ordered") {
    const start: number = first.attrs.order ?? 1;
    const width = String(start + items.length - 1).length;
    return { marker: (i) => `${String(start + i).padStart(width, " ")}. `, indent: width + 2 };
  }
  const marker = (i: number) => (items[i]?.attrs.kind === "task" ? `- [${items[i]?.attrs.checked ? "x" : " "}] ` : "- ");
  return { marker, indent: 2 };
}

/** Whether an item is one line of text with only tight items under it, so its run is written tight. */
function isTight(item: Node): boolean {
  if (item.firstChild?.type.name !== "paragraph") return false;
  for (let i = 1; i < item.childCount; i++) {
    const child = item.child(i);
    if (!isItem(child) || runOf(child) === "toggle" || !isTight(child)) return false;
  }
  return true;
}

/** A tight run, line by line: each item's marker and line `indent` in, then the runs under it. */
function writeLines(state: MarkdownSerializerState, items: readonly Node[], indent: string) {
  const { marker, indent: width } = markersOf(items);
  items.forEach((item, i) => {
    state.ensureNewLine();
    state.write(indent + marker(i));
    state.renderInline(item.child(0));
    for (let k = 1; k < item.childCount; ) {
      const nested = run(item, k);
      writeLines(state, nested, indent + " ".repeat(width));
      k += nested.length;
    }
  });
}

/**
 * Write `items` as one list. A tight run is a line per item; otherwise each item is a block, its
 * blocks indented under its marker by `wrapBlock`, with a blank line between items.
 */
function writeRun(state: MarkdownSerializerState, items: readonly Node[]) {
  const last = items[items.length - 1];
  if (!last) return;
  if (items.every(isTight)) {
    writeLines(state, items, "");
    state.closeBlock(last);
    return;
  }
  const { marker, indent } = markersOf(items);
  items.forEach((item, i) => {
    state.wrapBlock(" ".repeat(indent), marker(i), item, () => state.renderContent(item));
  });
}

/**
 * Each item's kind, order and tick as attributes on its own token, from the list around it,
 * GitHub's `[ ]` and a `:::toggle` container around it. markdown-it's lists and toggle containers
 * are only wrappers for a flat list's items, so their tokens go.
 */
function readItems(state: StateCore) {
  const schema: unknown = state.env.schema;
  if (!(schema instanceof Schema) || !schema.nodes.list?.isInGroup("flatList")) return;
  const { tokens } = state;
  // The wrappers around the token being read, innermost last, with how many items each has had.
  // `toggles` has already taken a toggle container's own list away, so its items are its children.
  const open: { kind: "bullet" | "ordered" | "toggle"; start: number; seen: number }[] = [];
  const out: Token[] = [];
  for (let i = 0, token: Token | undefined; (token = tokens[i]); i++) {
    const type = token.type;
    if (type === "bullet_list_open" || type === "ordered_list_open" || type === "container_toggle_open") {
      const kind = type === "ordered_list_open" ? "ordered" : type === "container_toggle_open" ? "toggle" : "bullet";
      open.push({ kind, start: Number(token.attrGet("start")) || 1, seen: 0 });
      continue;
    }
    if (type === "bullet_list_close" || type === "ordered_list_close" || type === "container_toggle_close") {
      open.pop();
      continue;
    }
    const wrapper = open.at(-1);
    if (type === "list_item_open") {
      const inline = tokens[i + 1]?.type === "paragraph_open" ? tokens[i + 2] : undefined;
      const box = inline?.children?.[0]?.type === "checkbox_input" ? inline.children[0] : undefined;
      if (inline?.children && box) inline.children = inline.children.slice(1);
      const kind = wrapper?.kind === "toggle" ? "toggle" : box ? "task" : (wrapper?.kind ?? "bullet");
      token.attrSet("kind", kind);
      if (box && box.attrGet("checked") !== null) token.attrSet("checked", "true");
      if (kind === "ordered" && wrapper && wrapper.seen === 0 && wrapper.start > 1) token.attrSet("order", String(wrapper.start));
      if (wrapper) wrapper.seen++;
    }
    out.push(token);
  }
  state.tokens = out;
}

const flatItems: MarkdownItPlugin = (md) => {
  md.core.ruler.push("flat_list_items", readItems);
};

/**
 * A flat list's items as Markdown's lists: bullets as `- `, numbers from their run's first (`3. `),
 * to-dos as GitHub's `- [ ] `, and toggles as `- ` items in a `:::toggle` container. Each run of
 * items of one kind is one list, and what is nested under an item is indented under it.
 */
export const defineFlatListMarkdown = () =>
  defineMarkdown({
    nodes: {
      list: (state, node, parent, index) => {
        // A later item of a run: written with the first.
        const before = parent.maybeChild(index - 1);
        if (isItem(before) && runOf(before) === runOf(node)) return;
        const items = run(parent, index);
        if (runOf(node) === "toggle") writeContainer(state, node, "toggle", {}, (inner) => writeRun(inner, items));
        else writeRun(state, items);
      },
    },
    tokens: {
      list_item: {
        block: "list",
        getAttrs: (token) => ({
          kind: token.attrGet("kind") ?? "bullet",
          checked: token.attrGet("checked") === "true",
          order: Number(token.attrGet("order")) || null,
        }),
      },
    },
    plugins: [toggles, flatItems],
  });
