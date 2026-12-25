import { attrsReader, type Command, toggleWrap, deleteBackward, isActive, nodeParts, nodeSpecs, sameFor, type Extension } from "@editor-components/core";
import type { AttributeSpec, NodeSpec } from "prosemirror-model";
import { blockType, turnInto } from "../block-types";
import { liftAtLineStart } from "../utils/schema";
import { container, markdownRule, tokenAttrs, writeContainer } from "@editor-components/markdown/rules";

/** Wrap the selected blocks in a callout, or lift them out of the one they are in. */
const toggleCallout: Command = toggleWrap("callout");

/** A callout's emoji and the name of its colour; their defaults are `callout`'s options. */
const calloutAttrs = { icon: { validate: "string" }, color: { validate: "string" } } as const satisfies Record<string, AttributeSpec>;

const calloutAttrsOf = attrsReader(calloutAttrs);

/** A callout's icon and colour. */
export interface CalloutAttrs {
  icon: string;
  color: string;
}

/**
 * Backspace at the start of a callout's first line: the callout is undone, its blocks left where it
 * was, turned back into text. ProseMirror's join would lift the first line
 * alone, leaving the rest in the box.
 */
const unwrapAtStart = liftAtLineStart(($cursor) => $cursor.index(-1) === 0 && $cursor.node(-1).type === $cursor.doc.type.schema.nodes.callout);

/** Options for `callout`: the icon and colour a new callout has. */
export interface CalloutOptions {
  icon?: string | undefined;
  color?: string | undefined;
}

/** The callout's spec, one for each icon and color, so adding the feature twice adds one spec. */
const calloutSpecs = sameFor(
  (icon: string, color: string): Record<string, NodeSpec> => ({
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
);

const calloutParts = nodeParts("callout", ["callout-icon", "callout-body"]);

/**
 * Callouts: blocks in a tinted box with an emoji, and `callout.toggle`. The colour is a name your
 * theme styles (`[data-color=yellow]`). The icon (`[data-slot=callout-icon]`) is decoration, hidden from
 * screen readers; to let people change it, draw it as a button in a node view. The icon and the
 * body (`[data-slot=callout-body]`) take what `nodeAttributes` give their names. Backspace at the
 * start of its first line undoes the callout, leaving its blocks.
 */
export function callout({ icon = "💡", color = "gray" }: CalloutOptions = {}): Extension {
  return [
    nodeSpecs.of(calloutSpecs(icon, color)),
    calloutParts,
    deleteBackward.handler.of(unwrapAtStart),
    blockType.of({
      id: "callout",
      title: "Callout",
      description: "Make writing stand out.",
      group: "block",
      keywords: ["note", "aside"],
      icon: "callout",
      node: "callout",
      turnInto: turnInto(toggleCallout, { into: "callout", children: true }),
      active: (state) => isActive(state, "callout"),
    }),
    callout.markdown,
  ];
}

/** GitHub's alerts (`> [!NOTE]`) as callouts: each kind's icon and color. */
const ALERTS: Record<string, { icon: string; color: string }> = {
  note: { icon: "ℹ️", color: "blue" },
  tip: { icon: "💡", color: "green" },
  important: { icon: "❗", color: "purple" },
  warning: { icon: "⚠️", color: "yellow" },
  caution: { icon: "🛑", color: "red" },
};

/**
 * Callouts as a container with their icon and color: `:::callout{icon="💡" color="gray"}`, the
 * blocks, then `:::`. GitHub's alerts (`> [!TIP]`) read as callouts too.
 */
callout.markdown = markdownRule.of({
  containers: { callout: true },
  nodes: {
    callout: (state, node) => writeContainer(state, node, "callout", calloutAttrsOf(node), (inner) => inner.renderContent(node)),
  },
  tokens: {
    container_callout: { block: "callout", getAttrs: (token) => tokenAttrs(token) },
    alert: { block: "callout", getAttrs: (token) => ALERTS[token.markup] ?? null },
    alert_title: { ignore: true, noCloseToken: true },
  },
  plugins: [container("callout")],
});

/** A callout's attributes, typed: its `icon` and `color`. */
callout.attrsOf = calloutAttrsOf;

/** Wrap the selected blocks in a callout, or lift them out of the one they are in. */
callout.toggle = toggleCallout;
