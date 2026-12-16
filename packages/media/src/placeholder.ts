import { facetValue } from "@editor-components/core";
import type { EditorState } from "prosemirror-state";
import { uploadPresence } from "./presence";
import { mediaKey, uploadOf } from "./state";
import { optionalTextAttr } from "./schema";

/* What a block filling in from a file shows: this peer's upload, or another's as presence says. */

/** Where the block filling in from a file is, and how far it has got: what its view shows. */
export interface MediaUploadState {
  /**
   * `uploading`; `failed`, here or on the peer that uploaded it; or `stale`: the document says it
   * is uploading, but no peer is (its uploader closed the page or went offline mid-upload), so it
   * won't finish.
   */
  status: "uploading" | "failed" | "stale";
  /**
   * This peer is uploading it: it has the file's `preview` and the upload's `progress`, and Retry
   * when it fails. Another peer's upload has only its status and name.
   */
  local: boolean;
  /** The file's name, as the document keeps it while it uploads. */
  name: string | null;
  /** The file's object URL, to show until the block's source is in. */
  preview: string | null;
  /** The share uploaded, 0 to 1, once the upload has said. */
  progress: number | null;
}

/**
 * The upload filling in the block at `pos`: this peer's, or another's, as the document and
 * `uploadPresence` say; null when none is. Another peer's upload is `uploading` or `failed` as its
 * presence says, and `stale` once no peer's presence has it. Until presence has said (the editor is
 * connecting), it is taken as uploading; with no `uploadPresence` at all, this peer takes itself as
 * the only one writing, so an upload it isn't running is `stale`.
 */
export function mediaUploadAt(state: EditorState, pos: number): MediaUploadState | null {
  const local = uploadOf(state, pos);
  if (local)
    return {
      status: local.failed ? "failed" : "uploading",
      local: true,
      name: local.name,
      preview: local.preview,
      progress: local.failed ? null : local.progress,
    };
  const node = state.doc.nodeAt(pos);
  const id = node && optionalTextAttr(node, "upload");
  if (!node || id === null) return null;
  const name = optionalTextAttr(node, "uploadName");
  const peers = mediaKey.getState(state)?.peers;
  const status = !facetValue(state, uploadPresence) ? "stale" : peers ? (peers.get(id) ?? "stale") : "uploading";
  return { status, local: false, name, preview: null, progress: null };
}
