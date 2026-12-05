import { defineNodes, wrapIn, union } from "@editor-components/core";

/** A callout's icon and colour. */
export interface CalloutAttrs {
  icon: string;
  color: string;
}

/** Wrap the selected blocks in a callout. */
export const wrapInCallout = (attrs?: Partial<CalloutAttrs>) => wrapIn("callout", attrs);

/**
 * Callouts (Notion's): blocks in a tinted box with an emoji. The colour is a name your theme styles
 * (`[data-color=yellow]`); the icon (`[data-callout-icon]`) is
 * decoration, hidden from screen readers; to let people change it, draw it as a button in a node view.
 */
export function defineCallout({ icon = "💡", color = "gray" }: Partial<CalloutAttrs> = {}) {
  return union(
    defineNodes({
      callout: {
        attrs: { icon: { default: icon, validate: "string" }, color: { default: color, validate: "string" } },
        content: "block+",
        group: "block",
        defining: true,
        parseDOM: [
          {
            tag: "aside[data-callout]",
            contentElement: "[data-callout-body]",
            getAttrs: (dom) => ({ icon: dom.dataset.icon || icon, color: dom.dataset.color || color }),
          },
        ],
        toDOM: (node) => [
          "aside",
          { "data-callout": "", "data-icon": node.attrs.icon, "data-color": node.attrs.color },
          ["span", { "data-callout-icon": "", contenteditable: "false", "aria-hidden": "true" }, node.attrs.icon],
          ["div", { "data-callout-body": "" }, 0],
        ],
      },
    }),
  );
}
