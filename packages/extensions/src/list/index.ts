import { defineInputRule, defineKeymap, defineNodes, enter, indent, isInside, outdent, sequence, union } from "@editor-components/core";
import { chainCommands } from "prosemirror-commands";
import { wrappingInputRule } from "prosemirror-inputrules";
import { liftListItem as pmLift, sinkListItem as pmSink, splitListItem as pmSplit, wrapInList } from "prosemirror-schema-list";
import type { Command } from "prosemirror-state";

const byName =
  (make: (state: Parameters<Command>[0]) => Command | null): Command =>
  (state, dispatch, view) =>
    make(state)?.(state, dispatch, view) ?? false;

const lift = byName((s) => (s.schema.nodes.list_item ? pmLift(s.schema.nodes.list_item) : null));
/** An empty item's line lifted out a level: out of the list from a top-level item. */
const liftEmpty: Command = (state, dispatch, view) => {
  const { $from, empty } = state.selection;
  if (!empty || $from.parent.content.size || $from.depth < 2 || $from.node(-1).type !== state.schema.nodes.list_item) return false;
  return lift(state, dispatch, view);
};
// ProseMirror's split leaves a top-level empty item to the next command; lifting it here makes the
// command whole, for a key of its own (Shift+Enter in a message box).
const split = chainCommands(
  byName((s) => (s.schema.nodes.list_item ? pmSplit(s.schema.nodes.list_item) : null)),
  liftEmpty,
);
const sink = byName((s) => (s.schema.nodes.list_item ? pmSink(s.schema.nodes.list_item) : null));

/** The textblock at the selection's start made a paragraph, as an item starts with one: a heading or a to-do. */
const paragraphFirst: Command = (state, dispatch) => {
  const { paragraph } = state.schema.nodes;
  const { $from } = state.selection;
  if (!paragraph || !$from.parent.isTextblock || $from.parent.type === paragraph) return false;
  dispatch?.(state.tr.setBlockType($from.pos, $from.pos, paragraph));
  return true;
};

/**
 * Wrap in the list type of this name, or lift out of it when the selection is already in one. A
 * heading or to-do becomes the item's paragraph.
 */
export const toggleListOf = (name: string): Command =>
  byName((s) => {
    const type = s.schema.nodes[name];
    if (!type) return null;
    return isInside(s, type) ? lift : chainCommands(wrapInList(type), sequence(paragraphFirst, wrapInList(type)));
  });

/** Wrap the selection in a bulleted list, or lift it out of one. */
export const toggleBulletList = () => toggleListOf("bullet_list");
/** Wrap the selection in a numbered list, or lift it out of one. */
export const toggleOrderedList = () => toggleListOf("ordered_list");
/** Start the next list item at the selection, or leave the list from an empty one (Enter). */
export const splitListItem = () => split;
/** Nest the list item at the selection one level deeper (Tab). */
export const sinkListItem = () => sink;
/** Move the list item at the selection one level out (Shift+Tab). */
export const liftListItem = () => lift;

/**
 * Bulleted and numbered lists: `- `, `* ` or `1. ` as you type; Enter starts the next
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
    enter.handler(split),
    indent.handler(sink),
    outdent.handler(lift),
    defineKeymap({ "Mod-Shift-8": toggleListOf("bullet_list"), "Mod-Shift-7": toggleListOf("ordered_list") }),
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
