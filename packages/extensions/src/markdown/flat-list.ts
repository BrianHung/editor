import { defineMarkdown, type MarkdownItPlugin, type MarkdownSerializerState, type StateCore, type Token, writeContainer } from "@editor-components/markdown";
import { type Node, Schema } from "prosemirror-model";
import { renderList } from "./list";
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

/** The items of a run, gathered into a list node of their own so `renderList` writes them as one list. */
const runs = new WeakSet<Node>();

function writeRun(state: MarkdownSerializerState, items: Node[]) {
  const first = items[0];
  if (!first) return;
  const list = first.type.create(null, items);
  runs.add(list);
  const kind = runOf(first);
  if (kind === "toggle") writeContainer(state, list, "toggle", {}, (inner) => renderList(inner, list, "  ", () => "- "));
  else if (kind === "ordered") {
    const start: number = first.attrs.order ?? 1;
    const width = String(start + items.length - 1).length;
    renderList(state, list, " ".repeat(width + 2), (i) => `${String(start + i).padStart(width, " ")}. `);
  } else renderList(state, list, "  ", (i) => (items[i]?.attrs.kind === "task" ? `- [${items[i]?.attrs.checked ? "x" : " "}] ` : "- "));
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
        // An item in its run's list: its blocks, after the marker `renderList` wrote.
        if (runs.has(parent)) return state.renderContent(node);
        // A later item of a run: written with the first.
        const before = parent.maybeChild(index - 1);
        if (isItem(before) && runOf(before) === runOf(node)) return;
        // Runs of other kinds stay apart by their markers. `renderList` parts two lists of one node
        // type with an extra blank line, and every run is a `list`, so the run before closes as a
        // block of another type: then they are as far apart as two blocks, or a line in a tight list.
        if (isItem(before)) state.closeBlock(node.type.schema.topNodeType.create());
        writeRun(state, run(parent, index));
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
