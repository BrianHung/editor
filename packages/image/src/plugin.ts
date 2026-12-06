import { mediaInsertPoint, onEmptyLine } from "@editor-components/media";
import { Plugin } from "prosemirror-state";

export { PREVIEW_ATTR, readAsDataURL } from "@editor-components/media";

/** Options for `defineImage`. */
export interface ImageOptions {
  /**
   * Turn a pasted, dropped or chosen file into the URL the image keeps. Default: the app's upload
   * for every media block (`defineMediaUpload`), else a `data:` URL, so the document holds the image
   * itself.
   */
  upload?: (file: File) => Promise<string>;
  /** Which files are images to take. Default: any `image/*`. */
  accept?: (file: File) => boolean;
  /** What an image shows while its file uploads, for screen readers. Default "Uploading image". */
  uploadingLabel?: string;
}

/** The defaults `defineImage` fills in. */
export const imageDefaults = (options: ImageOptions = {}): Required<Omit<ImageOptions, "upload">> & Pick<ImageOptions, "upload"> => ({
  upload: options.upload,
  accept: options.accept ?? ((file) => file.type.startsWith("image/")),
  uploadingLabel: options.uploadingLabel ?? "Uploading image",
});

/** A lone URL that names an image by its extension, or a `data:image` URL. */
export function isImageURL(text: string): boolean {
  const url = text.trim();
  if (/\s/.test(url)) return false;
  if (/^data:image\/[\w.+-]+[;,]/i.test(url)) return true;
  return /^https?:\/\/\S+\.(?:png|jpe?g|gif|webp|avif|svg|bmp|ico)(?:[?#]\S*)?$/i.test(url);
}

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
