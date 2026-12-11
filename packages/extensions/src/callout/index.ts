import { blockTypes, defineNodes, deleteBackward, isActive, toggleWrap, turnInto, union } from "@editor-components/core";
import { NodeRange } from "prosemirror-model";
import { type Command, TextSelection } from "prosemirror-state";
import { liftTarget } from "prosemirror-transform";

/** A callout's icon and colour. */
export interface CalloutAttrs {
  icon: string;
  color: string;
}

/** Wrap the selected blocks in a callout, or lift them out of the one they are in. */
export const toggleCallout = (attrs?: Partial<CalloutAttrs>) => toggleWrap("callout", attrs);

/**
 * Backspace at the start of a callout's first line: the callout is undone, its blocks left where it
 * was, as in Notion, where it turns back into text. ProseMirror's join would lift the first line
 * alone, leaving the rest in the box.
 */
const unwrapAtStart: Command = (state, dispatch) => {
  const $cursor = state.selection instanceof TextSelection ? state.selection.$cursor : null;
  if (!$cursor || $cursor.parentOffset > 0 || $cursor.depth < 2 || $cursor.index(-1) > 0) return false;
  if ($cursor.node(-1).type !== state.schema.nodes.callout) return false;
  const range = new NodeRange(state.doc.resolve($cursor.start(-1)), state.doc.resolve($cursor.end(-1)), $cursor.depth - 1);
  const target = liftTarget(range);
  if (target == null) return false;
  dispatch?.(state.tr.lift(range, target).scrollIntoView());
  return true;
};

/** Options for `defineCallout`: the icon and colour a new callout has. */
export type CalloutOptions = Partial<CalloutAttrs>;

/**
 * Callouts: blocks in a tinted box with an emoji, and `toggleCallout()`. The colour is a name your
 * theme styles (`[data-color=yellow]`). The icon (`[data-slot=callout-icon]`) is decoration, hidden from
 * screen readers; to let people change it, draw it as a button in a node view. Backspace at the
 * start of its first line undoes the callout, leaving its blocks.
 */
export function defineCallout({ icon = "💡", color = "gray" }: CalloutOptions = {}) {
  return union(
    defineNodes({
      callout: {
        attrs: { icon: { default: icon, validate: "string" }, color: { default: color, validate: "string" } },
        content: "block+",
        group: "block",
        defining: true,
        parseDOM: [
          {
            tag: "aside[data-node=callout]",
            contentElement: "[data-slot=callout-body]",
            getAttrs: (dom) => ({ icon: dom.dataset.icon || icon, color: dom.dataset.color || color }),
          },
        ],
        toDOM: (node) => [
          "aside",
          { "data-node": "callout", "data-icon": node.attrs.icon, "data-color": node.attrs.color },
          ["span", { "data-slot": "callout-icon", contenteditable: "false", "aria-hidden": "true" }, node.attrs.icon],
          ["div", { "data-slot": "callout-body" }, 0],
        ],
      },
    }),
    deleteBackward.handler(unwrapAtStart),
    blockTypes.of({
      id: "callout",
      title: "Callout",
      description: "Make writing stand out.",
      group: "block",
      keywords: ["note", "aside"],
      icon: "callout",
      node: "callout",
      turnInto: turnInto(toggleCallout(), { into: "callout", children: true }),
      isActive: (state) => isActive(state, "callout"),
    }),
  );
}
