import { defineNodes, deleteBackward, deleteForward, definePlugin, Priority, union, withPriority } from "@editor-components/core";
import { Fragment } from "prosemirror-model";
import { type Command, type EditorState, Plugin, TextSelection } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";

/** Options for `definePageTitle`. */
export interface PageTitleOptions {
  /** What an empty title shows. Default "Untitled". */
  placeholder?: string;
}

/**
 * A title as the page's first node: the `doc` holds `title block+`, so every page has one, and it
 * is text without marks, written `<h1 data-node="title">`. Enter in it starts the text below; it has no
 * handle and blocks don't move above it. While it is empty it shows `placeholder` as
 * `data-placeholder`.
 */
export function definePageTitle({ placeholder = "Untitled" }: PageTitleOptions = {}) {
  return union(
    // Above defineDoc(): the first definition of a name wins.
    withPriority(defineNodes({ doc: { content: "title block+" } }), Priority.high),
    defineNodes({
      title: {
        content: "text*",
        marks: "",
        defining: true,
        // Never node-selected: Backspace below it would select it and the next one erase it.
        selectable: false,
        parseDOM: [{ tag: "h1[data-node=title]", priority: 60 }],
        toDOM: () => ["h1", { "data-node": "title" }, 0],
      },
    }),
    withPriority(union(deleteBackward.handler(joinTitle(-1)), deleteForward.handler(joinTitle(1))), Priority.high),
    definePlugin(
      new Plugin({
        props: {
          decorations: ({ doc }) => {
            const title = doc.firstChild;
            if (title?.type.name !== "title" || title.content.size) return null;
            return DecorationSet.create(doc, [Decoration.node(0, title.nodeSize, { "data-placeholder": placeholder })]);
          },
        },
      }),
    ),
  );
}

/**
 * The block below the title joining it: Backspace at the block's start (`dir` -1), or Delete at the
 * title's end (1). Plain text joins as usual, by the next command, but when it is the page's only
 * block an empty line stays behind it, as the page must have one. Content a title can't hold (a line
 * break, a mention) would turn the join into selecting the title or the block, and the next key
 * would erase it; so the cursor moves across instead.
 */
const joinTitle =
  (dir: -1 | 1): Command =>
  (state, dispatch) => {
    const $cursor = state.selection instanceof TextSelection ? state.selection.$cursor : null;
    const title = state.doc.firstChild;
    if (!$cursor || title?.type.name !== "title") return false;
    const titleEnd = title.nodeSize - 1;
    const at = dir < 0 ? $cursor.depth === 1 && $cursor.parentOffset === 0 && $cursor.before() === title.nodeSize : $cursor.pos === titleEnd;
    const block = state.doc.maybeChild(1);
    // Below the title, a block that isn't text (a divider, an image) is selected, as anywhere.
    if (!at || !block?.isTextblock) return false;
    let plain = true;
    block.forEach((child) => {
      if (!child.isText) plain = false;
    });
    if (plain && state.doc.childCount > 2) return false;
    if (dispatch) {
      const tr = state.tr;
      let caret = dir < 0 ? titleEnd : title.nodeSize + 1;
      if (plain) {
        const line = (state.schema.nodes.paragraph ?? block.type).create();
        const text = Fragment.fromArray(block.content.content.map((child) => child.mark([])));
        tr.replaceWith(title.nodeSize, title.nodeSize + block.nodeSize, line).insert(titleEnd, text);
        caret = titleEnd;
      }
      dispatch(tr.setSelection(TextSelection.create(tr.doc, caret)).scrollIntoView());
    }
    return true;
  };

/** The page's title as text, or null when the page has no title node (no `definePageTitle`). */
export const pageTitleOf = (state: EditorState): string | null => {
  const first = state.doc.firstChild;
  return first?.type.name === "title" ? first.textContent : null;
};
