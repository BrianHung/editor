import { defineFacet, type Extension, type Facet, facetValue } from "@editor-components/core";
import { editorError } from "@editor-components/core/internal";
import type { EditorState } from "prosemirror-state";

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
export type MediaUpload = (file: File, options: MediaUploadOptions) => Promise<{ src: string }>;

/** The app's upload for every media block without one of its own. The last one added wins. */
const mediaUpload: Facet<MediaUpload, MediaUpload | undefined> = defineFacet<MediaUpload, MediaUpload | undefined>({
  name: "mediaUpload",
  combine: (inputs) => inputs[inputs.length - 1],
});

/**
 * Where files pasted, dropped or chosen in a picker go, for every media block without an `upload` of
 * its own: `defineMediaUpload(async (file, { onProgress, signal }) => ({ src: await put(file) }))`.
 * Without one, files become `data:` URLs.
 */
export const defineMediaUpload = (upload: MediaUpload): Extension => mediaUpload.of(upload);

/** A file as a `data:` URL: the upload when the app has none. */
const readAsDataURL: MediaUpload = (file, { signal }) =>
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
export const uploaderOf = (state: EditorState, own: MediaUpload | undefined): MediaUpload => own ?? facetValue(state, mediaUpload) ?? readAsDataURL;
