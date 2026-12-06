import { isFileURL, type MediaFileOptions, mediaInsertPoint, onEmptyLine } from "@editor-components/media";
import { Plugin } from "prosemirror-state";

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

/** The plugin behind `defineImage`: an image's address pasted on an empty line becomes the image. Files go through the media plugin. */
export function imagePlugin() {
  return new Plugin({
    props: {
      handlePaste(view, event) {
        const data = event.clipboardData;
        const type = view.state.schema.nodes.image_block;
        if (!data || !type || data.getData("text/html")) return false;
        // An image's address pasted on an empty line becomes the image; anywhere else it stays text.
        const text = data.getData("text/plain");
        if (!onEmptyLine(view.state) || !isImageURL(text)) return false;
        const at = mediaInsertPoint(view.state, view.state.selection.from, "image_block");
        if (at === null) return false;
        view.dispatch(view.state.tr.insert(at, type.create({ src: text.trim() })).scrollIntoView());
        return true;
      },
    },
  });
}
