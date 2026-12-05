import { defineCommands, defineInputRule, defineKeymap, defineNodeSpec, isInside, union } from "@editor-components/core";
import { wrappingInputRule } from "prosemirror-inputrules";
import { liftListItem, sinkListItem, splitListItem, wrapInList } from "prosemirror-schema-list";
import type { Command } from "prosemirror-state";

const byName =
  (make: (state: Parameters<Command>[0]) => Command | null): Command =>
  (state, dispatch, view) =>
    make(state)?.(state, dispatch, view) ?? false;

const split = byName((s) => (s.schema.nodes.list_item ? splitListItem(s.schema.nodes.list_item) : null));
const sink = byName((s) => (s.schema.nodes.list_item ? sinkListItem(s.schema.nodes.list_item) : null));
const lift = byName((s) => (s.schema.nodes.list_item ? liftListItem(s.schema.nodes.list_item) : null));

/** Wrap in a list of this type, or lift out of it when the selection is already in one. */
const toggleList = (name: "bullet_list" | "ordered_list"): Command =>
  byName((s) => {
    const type = s.schema.nodes[name];
    if (!type) return null;
    return isInside(s, type) ? lift : wrapInList(type);
  });

/**
 * Bulleted and numbered lists, as in Notion: `- `, `* ` or `1. ` as you type; Enter starts the next
 * item (on an empty item, leaves the list); Tab and Shift+Tab nest and un-nest; ⌘⇧8 and ⌘⇧7.
 */
export function defineList() {
  return union(
    defineNodeSpec({ name: "bullet_list", content: "list_item+", group: "block", parseDOM: [{ tag: "ul" }], toDOM: () => ["ul", 0] }),
    defineNodeSpec({
      name: "ordered_list",
      attrs: { order: { default: 1, validate: "number" } },
      content: "list_item+",
      group: "block",
      parseDOM: [{ tag: "ol", getAttrs: (dom) => ({ order: dom.hasAttribute("start") ? Number(dom.getAttribute("start")) : 1 }) }],
      toDOM: (node) => (node.attrs.order === 1 ? ["ol", 0] : ["ol", { start: node.attrs.order }, 0]),
    }),
    defineNodeSpec({ name: "list_item", content: "paragraph block*", defining: true, parseDOM: [{ tag: "li" }], toDOM: () => ["li", 0] }),
    defineCommands({
      toggleBulletList: () => toggleList("bullet_list"),
      toggleOrderedList: () => toggleList("ordered_list"),
      sinkListItem: () => sink,
      liftListItem: () => lift,
    }),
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
