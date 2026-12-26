import type { Popup, Reader } from "@editor-components/core";
import type { EditorState } from "prosemirror-state";
import { closeMediaPicker } from "./commands";
import { isMedia, mediaSourceOf, optionalTextAttr } from "./schema";
import { mediaKey, mediaPickerOf } from "./upload-state";

/** The media block whose picker is open: where it is, and what it holds now. */
export interface MediaPicker {
  pos: number;
  /** The block's node type: `"image"`, `"video"`, `"embed"`. */
  type: string;
  /** Its source now, to start a link field from; empty while it waits for one. */
  src: string;
  /** It has a source already, which a choice replaces. */
  replacing: boolean;
  /** An image's text alternative now, to start a field from; null for other blocks. */
  alt: string | null;
}

const samePicker = (a: MediaPicker | null, b: MediaPicker | null) =>
  a === b || (!!a && !!b && a.pos === b.pos && a.type === b.type && a.src === b.src && a.alt === b.alt);

/** One popup for each kind, so a part that names its kind inline each render reads the same one. */
const byKind = new Map<string, Popup<MediaPicker>>();

/**
 * The media picker, as a popup at its block, for the blocks of `kind` (a node type or a list of
 * them; every media block by default).
 */
export function mediaPicker(kind?: string | readonly string[]): Popup<MediaPicker> {
  const key = kind === undefined ? "" : typeof kind === "string" ? kind : kind.join(" ");
  let popup = byKind.get(key);
  if (!popup) {
    const types = key ? key.split(" ") : null;
    const open: Reader<MediaPicker | null> = Object.assign(
      (state: EditorState): MediaPicker | null => {
        const pos = mediaPickerOf(state);
        const node = pos === null ? null : state.doc.nodeAt(pos);
        if (pos === null || !isMedia(state, node) || (types && !types.includes(node.type.name))) return null;
        const src = mediaSourceOf(state, node);
        return { pos, type: node.type.name, src, replacing: !!src, alt: node.type.name === "image" ? optionalTextAttr(node, "alt") : null };
      },
      { equal: samePicker },
    );
    popup = {
      open,
      close: closeMediaPicker,
      anchor: "[data-slot=media-frame]",
      requires: { extension: "a media block (image(), video(), file())", has: (state) => mediaKey.getState(state) !== undefined },
    };
    byKind.set(key, popup);
  }
  return popup;
}
