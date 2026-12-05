import { defineInputRule, defineKeymap, defineNodes, isInside, union } from "@editor-components/core";
import { wrappingInputRule } from "prosemirror-inputrules";
import { liftListItem as pmLift, sinkListItem as pmSink, splitListItem as pmSplit, wrapInList } from "prosemirror-schema-list";
import type { Command } from "prosemirror-state";

const byName =
  (make: (state: Parameters<Command>[0]) => Command | null): Command =>
  (state, dispatch, view) =>
    make(state)?.(state, dispatch, view) ?? false;

const split = byName((s) => (s.schema.nodes.list_item ? pmSplit(s.schema.nodes.list_item) : null));
const sink = byName((s) => (s.schema.nodes.list_item ? pmSink(s.schema.nodes.list_item) : null));
const lift = byName((s) => (s.schema.nodes.list_item ? pmLift(s.schema.nodes.list_item) : null));

/** Wrap in a list of this type, or lift out of it when the selection is already in one. */
const toggleList = (name: "bullet_list" | "ordered_list"): Command =>
  byName((s) => {
    const type = s.schema.nodes[name];
    if (!type) return null;
    return isInside(s, type) ? lift : wrapInList(type);
  });

/** Wrap the selection in a bulleted list, or lift it out of one. */
export const toggleBulletList = () => toggleList("bullet_list");
/** Wrap the selection in a numbered list, or lift it out of one. */
export const toggleOrderedList = () => toggleList("ordered_list");
/** Start the next list item, or leave the list from an empty one: Enter's command in a list. */
export const splitListItem = () => split;
/** Nest the list item at the selection one level deeper (Tab). */
export const sinkListItem = () => sink;
/** Move the list item at the selection one level out (Shift+Tab). */
export const liftListItem = () => lift;

/**
 * Bulleted and numbered lists, as in Notion: `- `, `* ` or `1. ` as you type; Enter starts the next
 * item (on an empty item, leaves the list); Tab and Shift+Tab nest and un-nest; ⌘⇧8 and ⌘⇧7.
 */
export function defineList() {
  return union(
    defineNodes({ bullet_list: { content: "list_item+", group: "block", parseDOM: [{ tag: "ul" }], toDOM: () => ["ul", 0] } }),
    defineNodes({
      ordered_list: {
        attrs: { order: { default: 1, validate: "number" } },
        content: "list_item+",
        group: "block",
        parseDOM: [{ tag: "ol", getAttrs: (dom) => ({ order: Number.parseInt(dom.getAttribute("start") ?? "", 10) || 1 }) }],
        toDOM: (node) => (node.attrs.order === 1 ? ["ol", 0] : ["ol", { start: node.attrs.order }, 0]),
      },
    }),
    defineNodes({ list_item: { content: "paragraph block*", defining: true, parseDOM: [{ tag: "li" }], toDOM: () => ["li", 0] } }),
    defineKeymap({ Enter: split, Tab: sink, "Shift-Tab": lift, "Mod-Shift-8": toggleList("bullet_list"), "Mod-Shift-7": toggleList("ordered_list") }),
    defineInputRule(({ schema }) => [
      wrappingInputRule(/^\s*[-+*]\s$/, schema.nodes.bullet_list!),
      wrappingInputRule(
        /^(\d+)\.\s$/,
        schema.nodes.ordered_list!,
        (m) => ({ order: Number(m[1]) }),
        (m, node) => node.childCount + node.attrs.order === Number(m[1]),
      ),
    ]),
  );
}
