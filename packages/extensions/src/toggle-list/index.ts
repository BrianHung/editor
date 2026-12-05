import { Priority, defineInputRule, defineKeymap, defineNodes, definePlugin, union, withPriority } from "@editor-components/core";
import { splitBlock } from "prosemirror-commands";
import { wrappingInputRule } from "prosemirror-inputrules";
import type { Node } from "prosemirror-model";
import { type Command, type EditorState, Plugin, PluginKey, TextSelection } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { toggleListOf } from "../list";

/** Which toggles are folded: this reader's own, as in Notion, so kept in the editor's state, never the document. */
interface Folds {
  folded: ReadonlySet<number>;
  /** `aria-expanded` on every toggle item, and `data-folded` on the folded ones. */
  decorations: DecorationSet;
}
const key = new PluginKey<Folds>("toggle-list");

const isToggle = (state: { doc: EditorState["doc"] }, pos: number) => state.doc.resolve(pos).parent.type.name === "toggle_list";

/** Fold or unfold the toggle item at `pos`. */
export const toggleFold =
  (pos: number): Command =>
  (state, dispatch) => {
    if (state.doc.nodeAt(pos)?.type.name !== "list_item" || !isToggle(state, pos)) return false;
    dispatch?.(state.tr.setMeta(key, pos));
    return true;
  };

/** Wrap the selection in a toggle list, or lift it out of one. */
export const toggleToggleList = () => toggleListOf("toggle_list");

/** Whether the toggle item at `pos` is folded. */
export const isFolded = (state: EditorState, pos: number) => !!key.getState(state)?.folded.has(pos);

/** ⌘Enter in a toggle's summary folds or unfolds it, as in Notion. */
const foldAtCursor: Command = (state, dispatch) => {
  const { $from } = state.selection;
  // In code, ⌘Enter is the code block's own (it leaves the block).
  if ($from.depth < 2 || $from.index(-1) !== 0 || $from.parent.type.spec.code) return false;
  return toggleFold($from.before(-1))(state, dispatch);
};

function decorate(doc: Node, folded: ReadonlySet<number>): DecorationSet {
  const decorations: Decoration[] = [];
  doc.descendants((node, pos, parent) => {
    if (node.isTextblock) return false;
    if (parent?.type.name === "toggle_list") {
      const closed = folded.has(pos);
      decorations.push(Decoration.node(pos, pos + node.nodeSize, closed ? { "aria-expanded": "false", "data-folded": "" } : { "aria-expanded": "true" }));
    }
    return true;
  });
  return DecorationSet.create(doc, decorations);
}

const foldPlugin = () =>
  new Plugin<Folds>({
    key,
    state: {
      init: (_, state) => ({ folded: new Set(), decorations: decorate(state.doc, new Set()) }),
      apply(tr, prev) {
        const flip = tr.getMeta(key) as number | undefined;
        if (!tr.docChanged && flip === undefined) return prev;
        let folded: ReadonlySet<number> = prev.folded;
        if (tr.docChanged)
          folded = new Set([...folded].map((p) => tr.mapping.map(p)).filter((p) => tr.doc.nodeAt(p)?.type.name === "list_item" && isToggle(tr, p)));
        if (flip !== undefined) {
          const out = new Set(folded);
          if (!out.delete(flip)) out.add(flip);
          folded = out;
        }
        return { folded, decorations: decorate(tr.doc, folded) };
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
        if (!isFolded(view.state, itemPos)) return splitBlock(view.state, view.dispatch, view);
        const after = itemPos + item.nodeSize;
        const tr = view.state.tr.insert(after, item.type.create(null, view.state.schema.nodes.paragraph!.create()));
        view.dispatch(tr.setSelection(TextSelection.create(tr.doc, after + 2)).scrollIntoView());
        return true;
      },
      decorations: (state) => key.getState(state)?.decorations,
      // The arrow is the item's ::before, so a click on it lands on the <li> itself, left of its text.
      handleClickOn(view, _pos, node, nodePos, event, direct) {
        if (!direct || node.type.name !== "list_item" || !isToggle(view.state, nodePos)) return false;
        const li = view.nodeDOM(nodePos);
        const first = li instanceof HTMLElement ? li.firstElementChild : null;
        if (event.target !== li || !first || event.clientX >= first.getBoundingClientRect().left) return false;
        return toggleFold(nodePos)(view.state, view.dispatch);
      },
    },
  });

/**
 * Toggle lists (Notion's): `> ` as you type, so pair with `defineBlockquote({ trigger: '"' })`.
 * Items are ordinary list items (needs defineList), so Enter, Tab and Shift+Tab work as in any
 * list; an item's first block is its summary and the rest folds away. ⌘Enter in a summary
 * folds it, and every toggle item carries `aria-expanded`.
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
    withPriority(union(definePlugin(foldPlugin()), defineKeymap({ "Mod-Enter": foldAtCursor })), Priority.high),
    defineInputRule(({ schema }) => wrappingInputRule(/^>\s$/, schema.nodes.toggle_list!)),
  );
}
