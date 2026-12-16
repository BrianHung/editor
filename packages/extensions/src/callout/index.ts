import { attrsReader, defineNodes, deleteBackward, isActive, toggleWrap, union } from "@editor-components/core";
import { blockTypes, turnInto } from "../block-types";
import type { AttributeSpec } from "prosemirror-model";
import type { Command } from "prosemirror-state";
import { liftAtLineStart } from "../utils/lift";
import { type PastedBlockParser, pastedBlockParsers } from "../clipboard/pasted-blocks";

/** A callout's icon and colour. */
export interface CalloutAttrs {
  icon: string;
  color: string;
}

/** Wrap the selected blocks in a callout, or lift them out of the one they are in. */
export const toggleCallout: Command = toggleWrap("callout");

/**
 * Backspace at the start of a callout's first line: the callout is undone, its blocks left where it
 * was, as in Notion, where it turns back into text. ProseMirror's join would lift the first line
 * alone, leaving the rest in the box.
 */
const unwrapAtStart = liftAtLineStart(($cursor) => $cursor.index(-1) === 0 && $cursor.node(-1).type === $cursor.doc.type.schema.nodes.callout);

/** Options for `defineCallout`: the icon and colour a new callout has. */
export type CalloutOptions = Partial<CalloutAttrs>;

/** A callout's emoji and the name of its colour; their defaults are `defineCallout`'s options. */
const calloutAttrs = { icon: { validate: "string" }, color: { validate: "string" } } as const satisfies Record<string, AttributeSpec>;

export const calloutAttrsOf = attrsReader(calloutAttrs);

/** Notion's callout, with its emoji (not an uploaded icon) and its color, background or not, by name. */
const notionCallout: PastedBlockParser<"notion"> = {
  source: "notion",
  type: "callout",
  toHTML(b, ctx) {
    const icon = b.format?.page_icon;
    const attrs: Record<string, string> = { "data-node": "callout" };
    if (typeof icon === "string" && !/^(https?:|\/)/.test(icon)) attrs["data-icon"] = icon;
    const color = /^([a-z]+)(_background)?$/.exec(String(b.format?.block_color ?? ""))?.[1];
    if (color && color !== "default") attrs["data-color"] = color;
    // Notion keeps a callout's words in blocks under it, and its own title empty.
    const text = ctx.rich(b, "title");
    const body = ctx.children(b);
    return [
      ctx.el("aside", attrs, ctx.el("div", { "data-slot": "callout-body" }, ...(text.length || !body.length ? [ctx.el("p", {}, ...text)] : []), ...body)),
    ];
  },
};

/**
 * Callouts: blocks in a tinted box with an emoji, and `toggleCallout`. The colour is a name your
 * theme styles (`[data-color=yellow]`). The icon (`[data-slot=callout-icon]`) is decoration, hidden from
 * screen readers; to let people change it, draw it as a button in a node view. Backspace at the
 * start of its first line undoes the callout, leaving its blocks.
 */
export function defineCallout({ icon = "💡", color = "gray" }: CalloutOptions = {}) {
  return union(
    defineNodes({
      callout: {
        attrs: { icon: { ...calloutAttrs.icon, default: icon }, color: { ...calloutAttrs.color, default: color } },
        content: "block+",
        group: "block",
        defining: true,
        parseDOM: [
          {
            tag: "aside[data-node=callout]",
            contentElement: (dom) => dom.querySelector("[data-slot=callout-body]") ?? dom,
            getAttrs: (dom) => ({ icon: dom.dataset.icon || icon, color: dom.dataset.color || color }),
          },
        ],
        toDOM: (node) => {
          const { icon, color } = calloutAttrsOf(node);
          return [
            "aside",
            { "data-node": "callout", "data-icon": icon, "data-color": color },
            ["span", { "data-slot": "callout-icon", contenteditable: "false", "aria-hidden": "true" }, icon],
            ["div", { "data-slot": "callout-body" }, 0],
          ];
        },
      },
    }),
    deleteBackward.handler(unwrapAtStart),
    pastedBlockParsers.of(notionCallout),
    blockTypes.of({
      id: "callout",
      title: "Callout",
      description: "Make writing stand out.",
      group: "block",
      keywords: ["note", "aside"],
      icon: "callout",
      node: "callout",
      turnInto: turnInto(toggleCallout, { into: "callout", children: true }),
      isActive: (state) => isActive(state, "callout"),
    }),
  );
}
