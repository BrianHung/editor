import type { Node, Attrs } from "prosemirror-model";
import { InputRule } from "prosemirror-inputrules";
import { TextSelection, type Transaction, AllSelection, type EditorState } from "prosemirror-state";
import { liftTarget, Mapping } from "prosemirror-transform";
import { Command, type Extension, inputRule, isInCode, Prec } from "@editor-components/core";
import type { EditorView } from "prosemirror-view";
import { sharedAttrs } from "../utils/schema";
import {
  type Bound,
  changeLists,
  headsItem,
  isWrap,
  joinAdjacent,
  joinChildren,
  leaveAll,
  listRuns,
  type Selected,
  selected,
  type Span,
  titledType,
  wrapRuns,
} from "../utils/structure";

/**
 * Make the selected textblocks `type` with `attrs`, as prosemirror-commands' `setBlockType` does,
 * keeping the attributes both types have (a block id, say), so each stays the same block. Applies
 * when a selected textblock that can be one isn't one with them already.
 */
export const setBlockTypeKeepingAttrs =
  (name: string, attrs: Attrs = {}): Command =>
  (state, dispatch) => {
    const type = state.schema.nodes[name];
    if (!type) return false;
    const attrsOf = (node: Node): Attrs => ({ ...sharedAttrs(node, type), ...attrs });
    const is = (node: Node) => node.type === type && Object.entries(attrsOf(node)).every(([key, value]) => node.attrs[key] === value);
    let applies = false;
    for (const { $from, $to } of state.selection.ranges)
      state.doc.nodesBetween($from.pos, $to.pos, (node, pos) => {
        if (applies || !node.isTextblock) return !applies;
        if (is(node)) return false;
        const $pos = state.doc.resolve(pos);
        applies = node.type === type || $pos.parent.canReplaceWith($pos.index(), $pos.index() + 1, type);
        return false;
      });
    if (!applies) return false;
    if (dispatch) {
      const tr = state.tr;
      for (const { $from, $to } of state.selection.ranges) tr.setBlockType($from.pos, $to.pos, type, attrsOf);
      dispatch(tr.scrollIntoView());
    }
    return true;
  };

/** Options for `turnInto`. */
export interface TurnIntoOptions {
  /**
   * The wrapper the command makes, by node name (`bullet_list`, `blockquote`, `toggle_heading`): a
   * block already in one stays in it, so the command can toggle it or change its level.
   */
  into?: string | undefined;
  /**
   * Whether the block's children go with it into what the command makes, as a list or quote takes
   * them in. Without it they follow the block, one level out.
   */
  children?: boolean | undefined;
}

/** The transaction `commands` make run in turn (`sequence`), not dispatched; null when one fails. */
function made(state: EditorState, view: EditorView | undefined, ...commands: Command[]): Transaction | null {
  let tr: Transaction | null = null;
  Command.sequence(...commands)(state, (t) => void (tr = t), view);
  return tr;
}

/**
 * Run `commands`, one per span of `state`, in turn, each with the selection on its span as the ones
 * before it left it: a run can wrap the block holding a span before it.
 */
function overSpans(state: EditorState, view: EditorView | undefined, spans: readonly { span: Span; run: Command }[]): Transaction | null {
  const mapping = new Mapping();
  const select =
    ({ from, to }: Span): Command =>
    (state, dispatch) => {
      dispatch?.(state.tr.setSelection(TextSelection.create(state.doc, mapping.map(from), mapping.map(to, -1))));
      return true;
    };
  const tracked =
    (run: Command): Command =>
    (state, dispatch, view) =>
      run(
        state,
        dispatch &&
          ((tr) => {
            mapping.appendMapping(tr.mapping);
            dispatch(tr);
          }),
        view,
      );
  return made(state, view, ...spans.map(({ span, run }) => Command.sequence(select(span), tracked(run))));
}

/**
 * Make `command` work from any block, as "Turn into" does: the selected blocks leave a list item,
 * quote, callout or toggle heading, then `command` runs on them where they are. A title's children
 * follow it one level out or, with `children`, go inside what the command makes. When the command
 * doesn't apply there, as Text doesn't to a paragraph, the blocks only leave.
 *
 * With `into` and `children`:
 * - Items all turned into another list (bulleted to numbered, or to a toggle list) stay where they
 *   are, their list changed around them (`changeLists`), so they and their ids are kept.
 * - Blocks all in an `into` already stay as they are, where the command would toggle them off.
 *   In a titled one (a flat list's item, a toggle heading), the command gives each its kind or level.
 * - A selection with blocks in an `into` already and others (a bullet and the paragraph after it,
 *   made bulleted) leaves the first as they are, or gives them the kind or level, and makes the
 *   others `into` beside them, joined to them unless `into` is a titled one. A quote or callout
 *   wraps each stretch directly (`wrapRuns`); a list runs its command on each.
 * - Blocks in different columns are made `into` each in their own column, so the row stays.
 * - Anything else leaves and is wrapped again, and where a list command made each block an item of
 *   its own, `joinChildren` puts the children back in their item. The blocks leave only when the
 *   command can then take them in; when it can't, it fails and nothing changes.
 *
 * Asked without `dispatch`, it answers what the run does. Without `children` the blocks always
 * leave, so that is true, or, for blocks in no wrapper, the command's own answer. With `children`,
 * what it does depends on what the command makes of the blocks once they have left, so it makes the
 * transaction it would dispatch and answers whether that changes the document.
 */
export const turnInto =
  (command: Command, options: TurnIntoOptions = {}): Command =>
  (state, dispatch, view) => {
    const { from, to } = state.selection;
    const blocks = selected(state.doc, from, to, options.into);
    if (!options.children) {
      if (!blocks.ranges.length) return command(state, dispatch, view);
      if (blocks.ranges.some((range) => liftTarget(range) === null)) return false;
      if (!dispatch) return true;
    }
    // A selection of whole blocks (a block, or a block selection) maps through the blocks leaving by
    // its ends, which can land past the title the command must turn: their text is selected instead,
    // the titles and not their children, as a cursor in them would turn them. So every command
    // turns the blocks from a text selection, however they were selected.
    const spans = [...blocks.runs, ...blocks.held];
    const text =
      !(state.selection instanceof TextSelection || state.selection instanceof AllSelection) && spans.length
        ? TextSelection.create(state.doc, Math.min(...spans.map((span) => span.from)), Math.max(...spans.map((span) => span.to)))
        : null;
    const tr = turned(state, view, command, options, blocks, text);
    if (!tr?.docChanged) return false;
    dispatch?.(tr.scrollIntoView());
    return true;
  };

/** The transaction `turnInto` dispatches for `blocks`, the selection's, or null when it can't. */
function turned(
  state: EditorState,
  view: EditorView | undefined,
  command: Command,
  { into, children = false }: TurnIntoOptions,
  blocks: Selected,
  text: TextSelection | null,
): Transaction | null {
  const selection = text ?? state.selection;
  const { from, to } = selection;
  // The commands run with the selection on the blocks' text, set as their first step.
  const select: Command[] = text ? [(state, dispatch) => (dispatch?.(state.tr.setSelection(text)), true)] : [];
  const run = (...commands: Command[]) => made(state, view, ...select, ...commands);
  const type = children && into ? state.schema.nodes[into] : undefined;
  const { ranges, loose, runs, held, split } = blocks;
  const lists = type && !loose.length ? listRuns(ranges, type) : null;
  let tr: Transaction | null;
  // Runs apart (blocks already `into` between them, or in different columns) go one at a time, and
  // so do the blocks in a titled `into` already, which the command gives its kind or level.
  if (type && (held.length || split) && (runs.length || (held.length && titledType(type)))) {
    if (isWrap(type)) {
      tr = state.tr;
      if (!wrapRuns(tr, runs, type)) return null;
    } else {
      const self = turnInto(command, { into, children });
      // Blocks in a titled one already (a flat list's item, a toggle heading) have its kind or level set.
      const set: Command = (state, dispatch, view) => command(state, dispatch, view) || true;
      const spans = [...runs.map((span) => ({ span, run: self })), ...(titledType(type) ? held.map((span) => ({ span, run: set })) : [])];
      // From the last, so the spans before it stay where they are.
      spans.sort((a, b) => b.span.from - a.span.from);
      tr = overSpans(state, view, spans);
    }
    if (tr) joinAdjacent(tr, type, tr.mapping.map(from), tr.mapping.map(to));
  } else if (type && held.length && !runs.length && !titledType(type)) {
    // Every block is one already, which the command would toggle off: out of its list or quote.
    return null;
  } else if (!ranges.length) {
    // A wrapper over blocks in several columns would take the row in.
    return type && split && isWrap(type) ? null : run(command);
  } else if (ranges.some((range) => liftTarget(range) === null)) {
    return null;
  } else if (type && lists) {
    tr = state.tr;
    changeLists(tr, lists, type);
  } else {
    let bounds: Bound[] = [];
    let steps = 0;
    const leaving: Command = (state, dispatch) => {
      const tr = state.tr;
      bounds = leaveAll(tr, ranges, into, children);
      steps = tr.steps.length;
      dispatch?.(tr);
      return true;
    };
    // Without `children`, the blocks leave whether or not the command applies.
    tr = run(leaving, children ? command : (state, dispatch, view) => command(state, dispatch, view) || true);
    if (tr && children) joinChildren(tr, bounds, steps);
  }
  // Back to where the selection was, once the command has wrapped the wider one.
  if (tr && children) tr.setSelection(selection.getBookmark().map(tr.mapping).resolve(tr.doc));
  return tr;
}

/**
 * A Markdown shortcut for a kind of block: `pattern`, typed at a line's start (`# `, `[] `), goes, and
 * the line becomes what `command` makes of it, a `turnInto` command, from wherever the line is, as
 * "Turn into" makes it: a list item's line leaves its list to become a heading, a to-do becomes a
 * bulleted item. Where the command can't apply, the marker stays as text.
 *
 * Typed at the head of an item (a bullet's line, a to-do, a toggle's title), it comes first: the line
 * stands for the item, so the item becomes the block, in either list model, rather than an item
 * headed by it. Anywhere else it comes last, after every rule that changes a line in place (a heading
 * in a quote, a list joined to the one above, a heading made a toggle heading by `> `), so a feature
 * adds it beside its own rule and the shortcut works wherever its block can be made.
 */
export function turnIntoRule(pattern: RegExp, command: (match: RegExpMatchArray) => Command): Extension {
  const rule = (atItemHead: boolean) =>
    new InputRule(pattern, (state, match, start, end) => {
      const $start = state.doc.resolve(start);
      if (isInCode($start) || headsItem($start) !== atItemHead) return null;
      return withoutMarker(state, command(match), start, end);
    });
  return [Prec.high(inputRule.of(rule(true))), Prec.low(inputRule.of(rule(false)))];
}

/**
 * What `command` makes of `state`, then the marker typed from `start` to `end` taken out, or null
 * when the command doesn't apply. The command runs on the state the editor has, its plugins'
 * included (a state with the marker gone would be one that plugins had already appended to), and
 * the marker goes in the same transaction, so Backspace (`undoInputRule`) brings it back in one step.
 */
export function withoutMarker(state: EditorState, command: Command, start: number, end: number): Transaction | null {
  const tr = made(state, undefined, command);
  return tr?.delete(tr.mapping.map(start), tr.mapping.map(end)) ?? null;
}
