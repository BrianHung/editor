import { Priority, defineInputRule, defineNodes, definePlugin, union, withPriority } from "@editor-components/core";
import { splitBlock } from "prosemirror-commands";
import { wrappingInputRule } from "prosemirror-inputrules";
import { type EditorState, Plugin, PluginKey, TextSelection, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";

/** Which toggles are folded: this reader's own, as in Notion, so kept in the editor's state, never the document. */
const key = new PluginKey<ReadonlySet<number>>("toggle-list");

const isToggle = (state: { doc: EditorState["doc"] }, pos: number) => state.doc.resolve(pos).parent.type.name === "toggle_list";

/** Fold or unfold the toggle item at `pos`. */
export const toggleFold = (tr: Transaction, pos: number) => tr.setMeta(key, pos);

/** Whether the toggle item at `pos` is folded. */
export const isFolded = (state: EditorState, pos: number) => !!key.getState(state)?.has(pos);

const foldPlugin = () =>
  new Plugin<ReadonlySet<number>>({
    key,
    state: {
      init: () => new Set(),
      apply(tr, folded) {
        const flip = tr.getMeta(key) as number | undefined;
        let next: ReadonlySet<number> = folded;
        if (tr.docChanged)
          next = new Set([...folded].map((p) => tr.mapping.map(p)).filter((p) => tr.doc.nodeAt(p)?.type.name === "list_item" && isToggle(tr, p)));
        if (flip === undefined) return next;
        const out = new Set(next);
        if (!out.delete(flip)) out.add(flip);
        return out;
      },
    },
    props: {
      // Enter at the end of a toggle's summary: on an open toggle it goes inside, on a folded one it
      // starts the next toggle. An empty summary leaves the list (the list's own Enter).
      handleKeyDown(view, event) {
        if (event.key !== "Enter" || event.shiftKey || event.metaKey || event.ctrlKey || event.altKey) return false;
        const { $from, empty } = view.state.selection;
        if (!empty || $from.depth < 2 || $from.parentOffset !== $from.parent.content.size || $from.parent.content.size === 0) return false;
        const item = $from.node(-1);
        const itemPos = $from.before(-1);
        if (item.type.name !== "list_item" || $from.index(-1) !== 0 || !isToggle(view.state, itemPos)) return false;
        if (!key.getState(view.state)?.has(itemPos)) return splitBlock(view.state, view.dispatch, view);
        const after = itemPos + item.nodeSize;
        const tr = view.state.tr.insert(after, item.type.create(null, view.state.schema.nodes.paragraph!.create()));
        view.dispatch(tr.setSelection(TextSelection.create(tr.doc, after + 2)).scrollIntoView());
        return true;
      },
      decorations(state) {
        const folded = key.getState(state);
        if (!folded?.size) return null;
        return DecorationSet.create(
          state.doc,
          [...folded].flatMap((p) => {
            const node = state.doc.nodeAt(p);
            return node ? [Decoration.node(p, p + node.nodeSize, { "data-folded": "", "aria-expanded": "false" })] : [];
          }),
        );
      },
      // The arrow is the item's ::before, so a click on it lands on the <li> itself, left of its text.
      handleClickOn(view, _pos, node, nodePos, event, direct) {
        if (!direct || node.type.name !== "list_item" || !isToggle(view.state, nodePos)) return false;
        const li = view.nodeDOM(nodePos);
        const first = li instanceof HTMLElement ? li.firstElementChild : null;
        if (event.target !== li || !first || event.clientX >= first.getBoundingClientRect().left) return false;
        view.dispatch(toggleFold(view.state.tr, nodePos));
        return true;
      },
    },
  });

/**
 * Toggle lists (Notion's): `> ` as you type, so pair with `defineBlockquote({ trigger: '"' })`.
 * Items are ordinary list items (needs defineList), so Enter, Tab and Shift+Tab work as in any
 * list; an item's first block is its summary and the rest folds away.
 */
export function defineToggleList() {
  return union(
    defineNodes({
      toggle_list: {
        content: "list_item+",
        group: "block",
        parseDOM: [{ tag: "ul[data-toggle-list]" }],
        toDOM: () => ["ul", { "data-toggle-list": "" }, 0],
      },
    }),
    withPriority(definePlugin(foldPlugin()), Priority.high),
    defineInputRule(({ schema }) => wrappingInputRule(/^>\s$/, schema.nodes.toggle_list!)),
  );
}
