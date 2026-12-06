import { defineNodes, definePlugin, type Extension, Priority, union, withPriority } from "@editor-components/core";
import { type EditorState, Plugin } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";

/** Options for `definePageTitle`. */
export interface PageTitleOptions {
  /** What an empty title shows. Default "Untitled". */
  placeholder?: string;
}

/**
 * A title as the page's first node: the `doc` holds `title block+`, so every page has one, and it
 * is text without marks, written `<h1 data-page-title>`. Enter in it starts the text below; it has no
 * handle and blocks don't move above it. While it is empty it shows `placeholder` as
 * `data-placeholder`.
 */
export function definePageTitle({ placeholder = "Untitled" }: PageTitleOptions = {}): Extension<"title", never> {
  return union(
    // Above defineDoc(): the first definition of a name wins.
    withPriority(defineNodes({ doc: { content: "title block+" } }), Priority.high),
    defineNodes({
      title: {
        content: "text*",
        marks: "",
        defining: true,
        parseDOM: [{ tag: "h1[data-page-title]", priority: 60 }],
        toDOM: () => ["h1", { "data-page-title": "" }, 0],
      },
    }),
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
  ) as Extension<"title", never>;
}

/** The page's title as text, or null when the page has no title node (no `definePageTitle`). */
export const pageTitle = (state: EditorState): string | null => {
  const first = state.doc.firstChild;
  return first?.type.name === "title" ? first.textContent : null;
};
