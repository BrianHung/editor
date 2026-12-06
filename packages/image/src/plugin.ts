import { isFileURL, type MediaFileOptions } from "@editor-components/media";

/**
 * Options for `defineImage`: where its files upload (default: the app's upload for every media
 * block, `defineMediaUpload`, else a `data:` URL, so the document holds the image itself), which
 * files it takes (default any `image/*`), and what it says while one uploads (default "Uploading image").
 */
export type ImageOptions = MediaFileOptions;

/** A lone URL that names an image by its extension, or a `data:image` URL. */
export const isImageURL = (text: string): boolean => isFileURL(text, "image", ["png", "jpe?g", "gif", "webp", "avif", "svg", "bmp", "ico"]);

/** Whether a string is a URL an image block can show: `http(s)`, or a `data:image` URL. */
export function isEmbeddableURL(text: string): boolean {
  try {
    const url = new URL(text.trim());
    return url.protocol === "https:" || url.protocol === "http:" || /^data:image\//i.test(text.trim());
  } catch {
    return false;
  }
}
