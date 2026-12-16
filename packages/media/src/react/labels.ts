import { createContext, useContext, useMemo } from "react";

/** The words media blocks show. */
export interface MediaLabels {
  /** An empty caption with the cursor in it. */
  caption: string;
  /** A block whose file is uploading. */
  uploading: string;
  /** A block whose file didn't upload. */
  failed: string;
  /** An image whose source didn't load. */
  loadFailed: string;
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

/** The English words. */
const english: MediaLabels = {
  caption: "Write a caption…",
  uploading: "Uploading…",
  failed: "Upload failed",
  loadFailed: "This image couldn't be loaded.",
  retry: "Retry",
  stale: "Upload didn't finish",
  remove: "Remove",
  resizeWidth: "Resize width",
  resizeHeight: "Resize height",
  addImage: "Add an image",
  addVideo: "Embed or upload a video",
  addFile: "Upload or embed a file",
};

/** Other words for any of them: `<MediaLabels.Provider value={{ … }}>`; the rest stay English. */
export const MediaLabels = createContext<Partial<MediaLabels>>({});

/** The words in use: the provider's, and English for the rest. */
export function useMediaLabels(): MediaLabels {
  const words = useContext(MediaLabels);
  return useMemo(() => ({ ...english, ...words }), [words]);
}
