import { contentAttributes, type Extension, plugin, isInCode, decorationAttributesOf } from "@editor-components/core";
import type { EditorState } from "prosemirror-state";
import { Plugin } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";

/** Options for `placeholder`. */
export interface PlaceholderOptions {
  /** The text, or a function of the empty block ("Heading 1" on an empty heading). */
  text: string | ((block: { type: string; attrs: Record<string, unknown> }, state: EditorState) => string | null);
  /** Where it shows: only when the whole document is empty, or on whichever empty block has the cursor. */
  show?: "doc" | "block" | undefined;
  /**
   * Mark the empty block with `data-placeholder` for CSS to draw. On by default; off, the placeholder
   * is only the editor's `aria-placeholder`, for an app that draws its own.
   */
  markEmptyBlock?: boolean | undefined;
}

/** The placeholder of the document's one empty block, or null when the document has text. */
function emptyDocLabel(state: EditorState, text: PlaceholderOptions["text"]): string | null {
  const block = state.doc.firstChild;
  if (state.doc.childCount !== 1 || !block?.isTextblock || block.content.size) return null;
  return typeof text === "string" ? text : text({ type: block.type.name, attrs: block.attrs }, state);
}

/**
 * A placeholder on an empty block, as `data-placeholder` for your CSS to show
 * (`::before { content: attr(data-placeholder) }`). While the whole document is empty, the editor
 * has it as `aria-placeholder` too, for screen readers; with `markEmptyBlock: false`, that is all it has.
 */
export function placeholder({ text, show = "block", markEmptyBlock = true }: PlaceholderOptions): Extension {
  return [
    contentAttributes.of((state) => {
      const label = emptyDocLabel(state, text);
      return label ? { "aria-placeholder": label } : {};
    }),
    plugin.of(
      new Plugin({
        props: {
          decorations(state) {
            if (!markEmptyBlock) return null;
            const { doc, selection } = state;
            let pos: number;
            if (show === "doc") {
              if (doc.childCount !== 1 || !doc.firstChild?.isTextblock || doc.firstChild.content.size) return null;
              pos = 0;
            } else {
              const { $from, empty } = selection;
              if (!empty || !$from.parent.isTextblock || $from.parent.content.size || isInCode($from)) return null;
              pos = $from.before();
            }
            const node = doc.nodeAt(pos);
            if (!node) return null;
            const label = typeof text === "string" ? text : text({ type: node.type.name, attrs: node.attrs }, state);
            if (!label) return null;
            return DecorationSet.create(doc, [
              Decoration.node(pos, pos + node.nodeSize, decorationAttributesOf(state, "placeholder", { "data-placeholder": label })),
            ]);
          },
        },
      }),
    ),
  ];
}
