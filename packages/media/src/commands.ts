import { type Command, arrowIsForward } from "@editor-components/core";
import { history } from "@editor-components/extensions/history";
import type { Node, NodeType, ResolvedPos } from "prosemirror-model";
import { type EditorState, NodeSelection, Selection, TextSelection, type Transaction } from "prosemirror-state";
import { insertPoint } from "prosemirror-transform";
import { isMedia, mediaBlockFacet, mediaSourceOf, mediaSpec, type MediaAlign, type MediaAttrs } from "./schema";
import type { FileAttrs } from "./file";
import type { ImageAttrs } from "./image";
import type { VideoAttrs } from "./video";
import { mediaPickerOf, setMediaPicker } from "./upload-state";
import type { EditorView } from "prosemirror-view";

/*
 * Blocks that are selected whole and whose inline content is their caption: an image, an embed, a
 * bookmark. They share how the selection reaches them and leaves them.
 */

/** A captioned block the selection is on: selected whole, or with the cursor in its caption. */
interface CaptionedBlock {
  pos: number;
  node: Node;
  /** The cursor is in its caption, rather than the block selected whole. */
  inCaption: boolean;
}

/** The captioned block (one that passes `test`) the selection is on, if it is on one. */
export function captionedBlockAt(state: EditorState, test: (node: Node) => boolean): CaptionedBlock | null {
  const { selection } = state;
  if (selection instanceof NodeSelection && test(selection.node)) return { pos: selection.from, node: selection.node, inCaption: false };
  const { $from, $to } = selection;
  if ($from.depth > 0 && test($from.parent) && $from.sameParent($to)) return { pos: $from.before(), node: $from.parent, inCaption: true };
  return null;
}

type Dir = "up" | "down" | "left" | "right" | "backward";

/** The cursor, when it is at the edge of its line in the direction it is going. */
function atEdge(state: EditorState, view: EditorView | undefined, dir: Dir) {
  const $cursor = state.selection instanceof TextSelection ? state.selection.$cursor : null;
  if (!$cursor) return null;
  const forward = dir !== "backward" && arrowIsForward(view, dir, $cursor.pos);
  const edge = forward ? $cursor.parentOffset === $cursor.parent.content.size : $cursor.parentOffset === 0;
  if (view ? !view.endOfTextblock(dir, state) : !edge) return null;
  return $cursor;
}

const select = (state: EditorState, pos: number) => state.tr.setSelection(NodeSelection.create(state.doc, pos)).scrollIntoView();

/**
 * The arrow, Enter and Backspace keys around captioned blocks (those that pass `test`), which reach
 * a block whole and never split it.
 */
export function captionedBlockKeys(
  test: (node: Node) => boolean,
): Record<"ArrowUp" | "ArrowLeft" | "ArrowDown" | "ArrowRight" | "Enter" | "Backspace", Command> {
  /** The block beside the cursor's line, on the side it is going. */
  const beside = ($cursor: ResolvedPos, forward: boolean): number | null => {
    if ($cursor.depth === 0) return null;
    const $line = $cursor.doc.resolve(forward ? $cursor.after() : $cursor.before());
    const node = forward ? $line.nodeAfter : $line.nodeBefore;
    if (!node || !test(node)) return null;
    return forward ? $line.pos : $line.pos - node.nodeSize;
  };

  const arrow =
    (dir: Dir): Command =>
    (state, dispatch, view) => {
      const forward = dir !== "backward" && arrowIsForward(view, dir, state.selection.head);
      const { selection } = state;
      if (selection instanceof NodeSelection && test(selection.node)) {
        const { node, from, to } = selection;
        const next =
          forward && node.content.size
            ? TextSelection.create(state.doc, from + 1)
            : Selection.findFrom(state.doc.resolve(forward ? to : from), forward ? 1 : -1, true);
        // At the start or end of the page the key goes on: a gap cursor's handler puts one beside it.
        if (!next) return false;
        dispatch?.(state.tr.setSelection(next).scrollIntoView());
        return true;
      }
      const $cursor = atEdge(state, view, dir);
      if (!$cursor) return false;
      if (!forward && test($cursor.parent)) {
        dispatch?.(select(state, $cursor.before()));
        return true;
      }
      const block = beside($cursor, forward);
      if (block === null) return false;
      dispatch?.(select(state, block));
      return true;
    };

  const enter: Command = (state, dispatch) => {
    const { $from, $to } = state.selection;
    const paragraph = state.schema.nodes.paragraph;
    if (!test($from.parent) || !$from.sameParent($to) || !paragraph) return false;
    if (dispatch) {
      const rest = $from.parent.content.cut($to.parentOffset);
      const tr = state.tr.delete($from.pos, $from.end());
      const after = tr.mapping.map($from.after());
      tr.insert(after, paragraph.create(null, rest));
      dispatch(tr.setSelection(TextSelection.create(tr.doc, after + 1)).scrollIntoView());
    }
    return true;
  };

  const backspace: Command = (state, dispatch, view) => {
    const $cursor = atEdge(state, view, "backward");
    if (!$cursor) return false;
    if (test($cursor.parent)) {
      dispatch?.(select(state, $cursor.before()));
      return true;
    }
    const block = beside($cursor, false);
    if (block === null) return false;
    if (dispatch) {
      const tr = state.tr;
      if (!$cursor.parent.content.size && $cursor.node(-1).childCount > 1) tr.delete($cursor.before(), $cursor.after());
      dispatch(tr.setSelection(NodeSelection.create(tr.doc, block)).scrollIntoView());
    }
    return true;
  };

  return { ArrowUp: arrow("up"), ArrowLeft: arrow("left"), ArrowDown: arrow("down"), ArrowRight: arrow("right"), Enter: enter, Backspace: backspace };
}

/**
 * Where a block goes for a point: in place of an empty line (kept below it, for the next words), or
 * after the block the point is in. Inside columns and other containers, it stays in theirs; where
 * the empty line can't give way (a list item's first line), it goes after it.
 */
export function mediaInsertPoint(state: EditorState, pos: number, name: string): number | null {
  const type = state.schema.nodes[name];
  if (!type) return null;
  const $pos = state.doc.resolve(pos);
  let depth = $pos.depth;
  while (depth > 0 && !$pos.node(depth).isTextblock) depth--;
  if (depth === 0) return insertPoint(state.doc, pos, type);
  const before = $pos.before(depth);
  if ($pos.node(depth).content.size === 0 && insertPoint(state.doc, before, type) === before) return before;
  return insertPoint(state.doc, $pos.after(depth), type);
}
/** A media block the selection is on: selected whole, or with the cursor in its caption. */
export type SelectedMedia = CaptionedBlock;

/** The media block (or one of type `name`: `"image"`, `["embed", "bookmark"]`) the selection is on, if it is on one. */
export const selectedMediaOf = (state: EditorState, name?: string | readonly string[]): SelectedMedia | null =>
  captionedBlockAt(state, (node) =>
    name === undefined ? isMedia(state, node) : typeof name === "string" ? node.type.name === name : name.includes(node.type.name),
  );

/** The media block at `pos`, or the selected one when `pos` is left out. */
export function mediaAt(state: EditorState, pos?: number) {
  const at = pos ?? selectedMediaOf(state)?.pos;
  const node = at === undefined ? null : state.doc.nodeAt(at);
  return at !== undefined && isMedia(state, node) ? { pos: at, node } : null;
}

/** Keep a block selected whole if it was. */
const keepSelected = (state: EditorState, tr: Transaction, pos: number) =>
  state.selection instanceof NodeSelection && state.selection.from === pos ? tr.setSelection(NodeSelection.create(tr.doc, pos)) : tr;

/**
 * Put `block` in place of `from`–`to` (nothing, for an insertion), selected, with a line kept below
 * it to write on when it ends what it is in (the page, a column, a list item). What every media block
 * goes in by: `mediaBlock.insert`, a pasted link, an embed made from a link.
 */
export function placeMedia(tr: Transaction, from: number, to: number, block: Node): Transaction {
  tr.replaceWith(from, to, block);
  const after = from + block.nodeSize;
  const paragraph = tr.doc.type.schema.nodes.paragraph;
  if (paragraph && after === tr.doc.resolve(after).end()) tr.insert(after, paragraph.create());
  return tr.setSelection(NodeSelection.create(tr.doc, from));
}

/**
 * The attributes of each media block, by node name, for `mediaBlock.insert` and `mediaBlock.setAttrs`. A block
 * of your own adds its own: `declare module "@editor-components/media" { interface MediaBlockAttrs { audio: AudioAttrs } }`.
 */
export interface MediaBlockAttrs {
  image: ImageAttrs;
  video: VideoAttrs;
  file: FileAttrs;
}

/** The attributes of the media block `name`: its own, or any for a block not in `MediaBlockAttrs`. */
export type MediaBlockAttrsOf<N extends string> = N extends keyof MediaBlockAttrs ? MediaBlockAttrs[N] : Readonly<Record<string, unknown>>;

/**
 * Where a block put in at `at`, the insert point for the selection, ends what it replaces: the empty
 * line the cursor is on when the block goes before it (the line it was asked for on gives way), or
 * `at`, replacing nothing.
 */
export function givingWay(state: EditorState, at: number): number {
  const { $from, empty } = state.selection;
  const emptyLine = empty && $from.parent.isTextblock && !$from.parent.content.size && $from.depth > 0 && $from.before() === at;
  return emptyLine ? at + $from.parent.nodeSize : at;
}

/**
 * A media block of type `name`, selected, in place of an empty line or after the block the selection
 * ends in, with a line kept below it to write on. Without a source it waits for one, its picker
 * open: the `/` menu's "Image" is `mediaBlock.insert("image")`.
 */
export const insertMedia =
  <N extends string>(name: N, attrs: Partial<MediaBlockAttrsOf<N>> = {}): Command =>
  (state, dispatch) => {
    const type = state.schema.nodes[name];
    const at = type && mediaInsertPoint(state, state.selection.to, name);
    if (!type || at == null) return false;
    if (!dispatch) return true;
    const tr = state.tr;
    const block = type.create(attrs);
    placeMedia(tr, at, givingWay(state, at), block);
    if (!mediaSourceOf(state, block)) setMediaPicker(tr, at);
    dispatch(tr.scrollIntoView());
    return true;
  };

/** The attributes `mediaBlock.setAttrs` changes on a block of kind `N`: its own, and those images, videos and embeds share. */
export type SetMediaAttrs<N extends string = string> = MediaBlockAttrsOf<N> & MediaAttrs;

/** Which media block `mediaBlock.setAttrs` changes. */
export interface SetMediaAttrsOptions<N extends string = string> {
  /** The block's position. Default: the selected block. */
  pos?: number | undefined;
  /** Only a block of this kind, whose attributes `attrs` is typed as: `{ name: "image" }`. */
  name?: N | undefined;
}

/**
 * Change some of a media block's attributes (its `width`, `align`, `alt`…), the selected block's
 * by default; it stays selected if it was. Attributes it doesn't have, and `undefined` ones, are left.
 * `name` limits it to one kind of block, and types `attrs` as that kind's: `mediaBlock.setAttrs({ alt }, { pos, name: "image" })`.
 * Fails when the block has every one already.
 */
export const setMediaAttrs =
  <N extends string = string>(attrs: Partial<SetMediaAttrs<N>>, { pos, name }: SetMediaAttrsOptions<N> = {}): Command =>
  (state, dispatch) => {
    const block = mediaAt(state, pos);
    if (!block || (name && block.node.type.name !== name)) return false;
    const { node } = block;
    const changed = Object.entries(attrs).filter(([attr, value]) => attr in node.attrs && value !== undefined && node.attrs[attr] !== value);
    if (!changed.length) return false;
    if (dispatch) {
      const tr = state.tr;
      for (const [attr, value] of changed) tr.setNodeAttribute(block.pos, attr, value);
      dispatch(keepSelected(state, tr, block.pos));
    }
    return true;
  };

/** Align a media block narrower than its column, the selected one by default: `start`, `center` or `end`. */
export const setMediaAlign = (align: MediaAlign, pos?: number): Command => setMediaAttrs({ align }, { pos });

/** Remove the selected media block, the cursor going to the nearest line. */
export const removeMedia: Command = remove();

/** Remove the media block at `pos`, as `mediaBlock.remove` does the selected one. */
export const removeMediaAt = (pos: number): Command => remove(pos);

function remove(pos?: number): Command {
  return (state, dispatch) => {
    const block = mediaAt(state, pos);
    if (!block) return false;
    if (dispatch) {
      const tr = state.tr.delete(block.pos, block.pos + block.node.nodeSize);
      tr.setSelection(Selection.near(tr.doc.resolve(Math.min(block.pos, tr.doc.content.size))));
      dispatch(tr.scrollIntoView());
    }
    return true;
  };
}

/** Put the cursor at the end of the selected media block's caption, which shows while it is there. */
export const editMediaCaption: Command = editCaption();

/** Put the cursor at the end of the caption of the media block at `pos`. */
export const editMediaCaptionAt = (pos: number): Command => editCaption(pos);

function editCaption(pos?: number): Command {
  return (state, dispatch) => {
    const block = mediaAt(state, pos);
    // A block with no caption (a file, an atom) has nowhere to go.
    if (!block?.node.type.inlineContent) return false;
    dispatch?.(state.tr.setSelection(TextSelection.create(state.doc, block.pos + 1 + block.node.content.size)).scrollIntoView());
    return true;
  };
}

/**
 * ⌘⌥M: from a selected media block to the end of its caption; from the caption back to the block.
 * An empty caption hides again once the cursor leaves it.
 */
export const toggleMediaCaption: Command = (state, dispatch) => {
  const found = selectedMediaOf(state);
  if (!found) return false;
  if (!found.inCaption) return editMediaCaptionAt(found.pos)(state, dispatch);
  dispatch?.(state.tr.setSelection(NodeSelection.create(state.doc, found.pos)).scrollIntoView());
  return true;
};

/** Open the selected media block's picker: to give it a source, or another one. */
export const openMediaPicker: Command = openPicker();

/** Open the picker of the media block at `pos`, selecting it. */
export const openMediaPickerAt = (pos: number): Command => openPicker(pos);

function openPicker(pos?: number): Command {
  return (state, dispatch) => {
    const block = mediaAt(state, pos);
    if (!block) return false;
    dispatch?.(setMediaPicker(state.tr.setSelection(NodeSelection.create(state.doc, block.pos)), block.pos));
    return true;
  };
}

/** Close the media picker. Fails when none is open, so Escape goes on to others. */
export const closeMediaPicker: Command = (state, dispatch) => {
  if (mediaPickerOf(state) === null) return false;
  dispatch?.(setMediaPicker(state.tr, null));
  return true;
};

/**
 * Which media block a link given to the block at `pos` makes: the block's own type when it takes
 * the link, or another that claims it (`claimLinks`), with its attributes; null when none does.
 */
function mediaLinkTarget(state: EditorState, pos: number, url: string): { type: NodeType; attrs: Record<string, unknown> } | null {
  const node = state.doc.nodeAt(pos);
  const own = node && mediaSpec(state, node.type.name);
  if (!node || !own) return null;
  const attrs = own.link?.(url, state);
  if (attrs) return { type: node.type, attrs };
  for (const spec of mediaBlockFacet.get(state)) {
    const type = state.schema.nodes[spec.name];
    const claimed = spec.claimLinks && spec.name !== own.name && type && spec.link?.(url, state);
    if (claimed) return { type, attrs: claimed };
  }
  return null;
}

/** Which media block `mediaBlock.setLink` changes, and what else it sets. */
export interface SetMediaLinkOptions {
  /** Other attributes to set with the link: `{ alt }`. */
  attrs?: Readonly<Record<string, unknown>> | undefined;
  /** The block's position. Default: the block whose picker is open, else the selected one. */
  pos?: number | undefined;
}

/**
 * Give a media block (the one whose picker is open, else the selected one) a link as its source, from its picker, with any
 * other attributes (`{ attrs: { alt } }`), and close the picker. A link the block doesn't take but another
 * claims turns it into that block, keeping its caption, width and alignment. A link in place of an
 * upload stops the upload. Fails, changing nothing, when no block takes the link.
 */
export const setMediaLink =
  (url: string, { attrs, pos }: SetMediaLinkOptions = {}): Command =>
  (state, dispatch) => {
    const block = mediaAt(state, pos ?? mediaPickerOf(state) ?? undefined);
    const target = block && mediaLinkTarget(state, block.pos, url);
    if (!block || !target) return false;
    if (dispatch) {
      const { node, pos: at } = block;
      // A new source has a shape of its own, measured as it goes in.
      const next = { ...attrs, ...target.attrs };
      let tr: Transaction;
      if (target.type === node.type) {
        const reset = Object.fromEntries(["aspectRatio", "upload", "uploadName"].filter((name) => name in node.attrs).map((name) => [name, null]));
        tr = state.tr.setNodeMarkup(at, undefined, { ...node.attrs, ...reset, ...next });
      } else {
        const kept = Object.fromEntries(["width", "align", "layout"].filter((name) => name in node.attrs).map((name) => [name, node.attrs[name]]));
        tr = history.isolate(state.tr).replaceWith(at, at + node.nodeSize, target.type.create({ ...kept, ...next }, node.content));
      }
      dispatch(setMediaPicker(tr.setSelection(NodeSelection.create(tr.doc, at)), null).scrollIntoView());
    }
    return true;
  };

/** Whether a link would go in a media block (the one whose picker is open by default), as itself or as a block that claims it. */
export const acceptsMediaLink = (state: EditorState, url: string, pos?: number): boolean => {
  const at = pos ?? mediaPickerOf(state);
  return at !== null && !!mediaLinkTarget(state, at, url);
};

export const insertImageInline =
  (attrs: { src: string; alt?: string | null | undefined; title?: string | null | undefined }): Command =>
  (state, dispatch) => {
    const type = state.schema.nodes.image_inline;
    const { $from, $to } = state.selection;
    if (!type || !$from.sameParent($to) || !$from.parent.inlineContent || !$from.parent.canReplaceWith($from.index(), $to.index(), type)) return false;
    dispatch?.(state.tr.replaceSelectionWith(type.create(attrs)).scrollIntoView());
    return true;
  };
