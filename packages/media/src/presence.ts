import { defineFacet, type Extension, type Facet } from "@editor-components/core";

/** Where an upload under way is, as its uploader's presence says. */
export type UploadPresenceStatus = "uploading" | "failed";

/** One upload a peer is running, or holds after it failed: what travels in presence. */
export interface UploadPresenceEntry {
  /** The upload's id, as the block it fills in holds it in `upload`. */
  id: string;
  status: UploadPresenceStatus;
}

/**
 * How uploads under way travel between peers: in the binding's presence (a Yjs or Loro awareness,
 * automerge-repo's `Presence`), never in the document. Presence goes when its peer does, on a
 * disconnect or when it times out, so an upload whose uploader closed the page stops being anyone's.
 */
export interface UploadPresence {
  /** Say what this peer is uploading: the whole list each time it changes, `[]` when none are left. */
  publish(uploads: readonly UploadPresenceEntry[]): void;
  /**
   * Every other peer's uploads. `null` while this peer can't see the others (it is connecting, or
   * offline): the editor then keeps what it last knew rather than take everyone as gone.
   */
  read(): Iterable<UploadPresenceEntry> | null;
  /** Call `changed` whenever `read` may give something else. Returns what stops it. */
  subscribe(changed: () => void): () => void;
}

/** The app's upload presence. The last one added wins. */
export const uploadPresence: Facet<UploadPresence, UploadPresence | undefined> = defineFacet<UploadPresence, UploadPresence | undefined>({
  static: true,
  name: "uploadPresence",
  combine: (inputs) => inputs[inputs.length - 1],
});

/**
 * Tell other peers which uploads this one is running, and hear which they are, through the
 * binding's presence: `defineUploadPresence({ publish, read, subscribe })`.
 *
 * Without it, the editor takes itself as the only one writing: a block marked as uploading that it
 * isn't uploading itself (left by a page closed mid-upload) shows "Upload didn't finish". A
 * collaborative editor wants it, or each peer sees the others' uploads that way.
 */
export const defineUploadPresence = (presence: UploadPresence): Extension<never, never> => uploadPresence.of(presence);
