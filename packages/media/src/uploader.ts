import { type Extension, Facet, editorError } from "@editor-components/core";
import type { EditorState } from "prosemirror-state";

// The app's way to upload a file, and to tell peers of the uploads under way (presence).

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
  get(): Iterable<UploadPresenceEntry> | null;
  /** Call `changed` whenever `get` may give something else. Returns what stops it. */
  subscribe(changed: () => void): () => void;
}

/**
 * Tell other peers which uploads this one is running, and hear which they are, through the binding's
 * presence: `uploadPresence.of(presence)`. The last one added wins.
 */
export const uploadPresence: Facet<UploadPresence, UploadPresence | undefined> = Facet.define<UploadPresence, UploadPresence | undefined>({
  name: "uploadPresence",
  combine: (inputs) => inputs[inputs.length - 1],
});

/* The app's upload: where a block's file goes, and what gives back its URL. */

/** How far a file has uploaded, as an `XMLHttpRequest`'s progress event says it. */
export interface MediaUploadProgress {
  loaded: number;
  total: number;
}

/** What an upload is given besides its file. */
export interface MediaUploadOptions {
  /** Call as it goes, for blocks that show how far it has got. */
  onProgress: (progress: MediaUploadProgress) => void;
  /** Aborted when the upload is no longer wanted: its block was deleted or undone, or the editor closed. */
  signal: AbortSignal;
}

/**
 * The app's upload: send a file to its storage and give back the URL the block keeps. Call
 * `onProgress` as it goes, and stop when `signal` aborts. A rejected promise is a failed upload.
 */
export type MediaUploader = (file: File, options: MediaUploadOptions) => Promise<{ src: string }>;

/** The app's upload for every media block without one of its own. The last one added wins. */
const mediaUploadFacet: Facet<MediaUploader, MediaUploader | undefined> = Facet.define<MediaUploader, MediaUploader | undefined>({
  name: "mediaUpload",
  combine: (inputs) => inputs[inputs.length - 1],
});

/**
 * Where files pasted, dropped or chosen in a picker go, for every media block without an `upload` of
 * its own: `mediaUpload(async (file, { onProgress, signal }) => ({ src: await put(file) }))`.
 * Without one, files become `data:` URLs.
 */
export const mediaUpload = (upload: MediaUploader): Extension => mediaUploadFacet.of(upload);

/** A file as a `data:` URL: the upload when the app has none. */
const readAsDataURL: MediaUploader = (file, { signal }) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    const abort = () => reader.abort();
    // The signal may outlive the read: let go of it once the read is over.
    reader.onloadend = () => signal.removeEventListener("abort", abort);
    reader.onload = () =>
      typeof reader.result === "string"
        ? resolve({ src: reader.result })
        : reject(editorError("media/not-data-url", "Not read as a data: URL", { kind: TypeError }));
    reader.onerror = () => reject(reader.error);
    reader.onabort = () => reject(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
    reader.readAsDataURL(file);
  });

/** Where a block's files upload: its own `upload`, else the app's, else into `data:` URLs. */
export const uploaderOf = (state: EditorState, own: MediaUploader | undefined): MediaUploader => own ?? mediaUploadFacet.get(state) ?? readAsDataURL;
