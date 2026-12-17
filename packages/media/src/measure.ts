import type { MediaMeasureOptions, MediaSize } from "./spec";

/** How long a source may take to say its size before it is given up on. */
const TIMEOUT = 10_000;

/** Load `src` into an element off the page until it knows its size, or give up with null (also when `signal` aborts). */
function load<E extends HTMLImageElement | HTMLVideoElement>(
  element: E,
  event: string,
  size: (element: E) => MediaSize,
  src: string,
  signal: AbortSignal,
): Promise<MediaSize | null> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve(null);
    const done = (value: MediaSize | null) => {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      element.removeAttribute("src");
      resolve(value && value.width > 0 && value.height > 0 ? value : null);
    };
    const abort = () => done(null);
    const timer = setTimeout(abort, TIMEOUT);
    signal.addEventListener("abort", abort, { once: true });
    element.addEventListener(event, () => done(size(element)), { once: true });
    element.addEventListener("error", abort, { once: true });
    element.src = src;
  });
}

/** A picture's natural size in CSS pixels, loaded in `document` (the editor's), or null when it doesn't load. */
export function measureImage(src: string, { ownerDocument, signal }: MediaMeasureOptions): Promise<MediaSize | null> {
  return load(ownerDocument.createElement("img"), "load", (img) => ({ width: img.naturalWidth, height: img.naturalHeight }), src, signal);
}

/** A video's frame size in CSS pixels, from its metadata loaded in `document`, or null when that doesn't load. */
export function measureVideo(src: string, { ownerDocument, signal }: MediaMeasureOptions): Promise<MediaSize | null> {
  const video = ownerDocument.createElement("video");
  video.preload = "metadata";
  video.muted = true;
  return load(video, "loadedmetadata", (v) => ({ width: v.videoWidth, height: v.videoHeight }), src, signal);
}
