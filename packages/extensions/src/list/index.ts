import { defineInputRule, defineKeymap, defineNodes, enter, indent, isInside, outdent, sequence, union } from "@editor-components/core";
import { chainCommands } from "prosemirror-commands";
import { wrappingInputRule } from "prosemirror-inputrules";
import { liftListItem as pmLift, sinkListItem as pmSink, splitListItem as pmSplit, wrapInList } from "prosemirror-schema-list";
import { type Command, type EditorState, TextSelection, type Transaction } from "prosemirror-state";

const byName =
  (make: (state: Parameters<Command>[0]) => Command | null): Command =>
  (state, dispatch, view) =>
    make(state)?.(state, dispatch, view) ?? false;

const lift = byName((s) => (s.schema.nodes.list_item ? pmLift(s.schema.nodes.list_item) : null));
/** Whether the selection is an empty line that is a list item's own. */
const inEmptyItem = (state: EditorState) => {
  const { $from, empty } = state.selection;
  return empty && !$from.parent.content.size && $from.depth >= 2 && $from.node(-1).type === state.schema.nodes.list_item;
};
/** An empty item's line lifted out a level: out of the list from a top-level item. */
const liftEmpty: Command = (state, dispatch, view) => inEmptyItem(state) && lift(state, dispatch, view);
/** An empty item's line lifted out of every list it is in, as one change. */
const leaveEmpty: Command = (state, dispatch) => {
  if (!inEmptyItem(state) || !lift(state)) return false;
  if (!dispatch) return true;
  const tr = state.tr;
  let at = state;
  const apply = (step: Transaction) => {
    for (const s of step.steps) tr.step(s);
    at = at.apply(step);
  };
  let more = true;
  while (more) more = inEmptyItem(at) && lift(at, apply);
  dispatch(tr.setSelection(TextSelection.create(tr.doc, at.selection.from)).scrollIntoView());
  return true;
};
// ProseMirror's split leaves a top-level empty item to the next command; lifting it here makes the
// command whole, for a key of its own (Shift+Enter in a message box).
const pmSplitItem = byName((s) => (s.schema.nodes.list_item ? pmSplit(s.schema.nodes.list_item) : null));
const split = chainCommands(pmSplitItem, liftEmpty);
const splitLeaving = chainCommands(leaveEmpty, pmSplitItem);
const sink = byName((s) => (s.schema.nodes.list_item ? pmSink(s.schema.nodes.list_item) : null));

/** The textblock at the selection's start made a paragraph, as an item starts with one: a heading or a to-do. */
const paragraphFirst: Command = (state, dispatch) => {
  const { paragraph } = state.schema.nodes;
  const { $from } = state.selection;
  if (!paragraph || !$from.parent.isTextblock || $from.parent.type === paragraph) return false;
  dispatch?.(state.tr.setBlockType($from.pos, $from.pos, paragraph));
  return true;
};

/** The list the selection is in, nearest first: the parent of its nearest list item. */
const nearestList = (state: EditorState) => {
  const { $from } = state.selection;
  for (let d = $from.depth - 1; d > 0; d--) if ($from.node(d + 1).type === state.schema.nodes.list_item) return { node: $from.node(d), pos: $from.before(d) };
  return null;
};

/**
 * Wrap in the list type of this name, lift out of it when the selection is already in one, or turn
 * the list it is in into one. A heading or to-do becomes the item's paragraph.
 */
export const toggleListOf = (name: string): Command =>
  byName((s) => {
    const type = s.schema.nodes[name];
    if (!type) return null;
    const list = nearestList(s);
    if (list && list.node.type !== type && type.validContent(list.node.content))
      return (state, dispatch) => {
        dispatch?.(state.tr.setNodeMarkup(list.pos, type));
        return true;
      };
    return isInside(s, type) ? lift : chainCommands(wrapInList(type), sequence(paragraphFirst, wrapInList(type)));
  });

/** Wrap the selection in a bulleted list, lift it out of one, or turn the list it is in into one. */
export const toggleBulletList = () => toggleListOf("bullet_list");
/** Wrap the selection in a numbered list, lift it out of one, or turn the list it is in into one. */
export const toggleOrderedList = () => toggleListOf("ordered_list");
/** Options for `splitListItem`. */
export interface SplitListItemOptions {
  /** Where an empty item goes: out one level (the default, as Enter does), or out of the whole list. */
  leave?: "level" | "list";
}

/** Start the next list item at the selection, or move an empty one out a level, or out of the list (Enter). */
export const splitListItem = ({ leave = "level" }: SplitListItemOptions = {}) => (leave === "list" ? splitLeaving : split);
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
