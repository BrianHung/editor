import { createContext } from "react";

/** The words media blocks show. */
export interface MediaLabels {
  /** An empty caption with the cursor in it. */
  caption: string;
  /** A block whose file is uploading. */
  uploading: string;
  /** A block whose file didn't upload. */
  failed: string;
  /** The button that uploads it again. */
  retry: string;
  /** A block another peer was uploading into when it went away. */
  stale: string;
  /** The button that deletes a block whose upload failed or didn't finish. */
  remove: string;
  /** The resize handles, for screen readers. */
  resizeWidth: string;
  resizeHeight: string;
  /** The button an empty image, video or file shows, which opens its picker. */
  addImage: string;
  addVideo: string;
  addFile: string;
}

/** The English labels. */
export const defaultMediaLabels: MediaLabels = {
  caption: "Write a caption…",
  uploading: "Uploading…",
  failed: "Upload failed",
  retry: "Retry",
  stale: "Upload didn't finish",
  remove: "Remove",
  resizeWidth: "Resize width",
  resizeHeight: "Resize height",
  addImage: "Add an image",
  addVideo: "Embed or upload a video",
  addFile: "Upload or embed a file",
};

/** Other words for media blocks: wrap the editor in `<MediaLabels.Provider value={{ ...defaultMediaLabels, … }}>`. */
export const MediaLabels = createContext<MediaLabels>(defaultMediaLabels);
