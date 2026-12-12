import type { MediaSize } from "./blocks";

/** How long a source may take to say its size before it is given up on. */
const TIMEOUT = 10_000;

/** Load `src` into an element off the page until it knows its size, or give up with null. */
function load<E extends HTMLImageElement | HTMLVideoElement>(
  element: E,
  event: string,
  size: (element: E) => MediaSize,
  src: string,
): Promise<MediaSize | null> {
  return new Promise((resolve) => {
    const done = (value: MediaSize | null) => {
      clearTimeout(timer);
      element.removeAttribute("src");
      resolve(value && value.width > 0 && value.height > 0 ? value : null);
    };
    const timer = setTimeout(() => done(null), TIMEOUT);
    element.addEventListener(event, () => done(size(element)), { once: true });
    element.addEventListener("error", () => done(null), { once: true });
    element.src = src;
  });
}

/** A picture's natural size in CSS pixels, loaded in `document` (the editor's), or null when it doesn't load. */
export function measureImage(src: string, ownerDocument: Document): Promise<MediaSize | null> {
  return load(ownerDocument.createElement("img"), "load", (img) => ({ width: img.naturalWidth, height: img.naturalHeight }), src);
}

/** A video's frame size in CSS pixels, from its metadata loaded in `document`, or null when that doesn't load. */
export function measureVideo(src: string, ownerDocument: Document): Promise<MediaSize | null> {
  const video = ownerDocument.createElement("video");
  video.preload = "metadata";
  video.muted = true;
  return load(video, "loadedmetadata", (v) => ({ width: v.videoWidth, height: v.videoHeight }), src);
}
