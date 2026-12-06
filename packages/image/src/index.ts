import { defineBlockWidth, defineNodes, union } from "@editor-components/core";
import { defineMediaBlock } from "@editor-components/media";
import { type ImageOptions, isEmbeddableURL, isImageURL } from "./plugin";
import { imageBlock, imageInline } from "./schema";

export {
  insertImage,
  insertImageInline,
  type SelectedImage,
  selectedImage,
  setImageAttrs,
} from "./commands";
export { type ImageOptions, isEmbeddableURL, isImageURL } from "./plugin";
export { type ImageAlign, type ImageAttrs, imageBlock, imageInline } from "./schema";

/**
 * Images: `image_block`, on its own line with an optional caption, and `image_inline`, in a line of
 * text. Pasting or dropping image files uploads them (`options.upload`) and puts them in as blocks,
 * with a placeholder while each uploads; an image's address pasted on an empty line becomes the
 * image. Arrows select an image block whole, Enter in its caption starts the next line, ⌘⌥M goes
 * to and from the caption: what every media block shares, from `@editor-components/media`.
 *
 * The nodes render as plain `<figure>` and `<img>`. For resizing, alignment and the caption's
 * placeholder, add `defineImageViews()` from `@editor-components/image/react`.
 */
export function defineImage({ upload, accept = (file) => file.type.startsWith("image/"), uploadingLabel = "Uploading image" }: ImageOptions = {}) {
  return union(
    defineNodes({ image_block: imageBlock, image_inline: imageInline }),
    // On a page, past the text column: `layout` `wide` or `full`, as tables and code blocks have.
    defineBlockWidth({ type: "image_block" }),
    defineMediaBlock({
      name: "image_block",
      upload,
      accept,
      uploadingLabel,
      link: (url) => (isEmbeddableURL(url) ? { src: url.trim() } : null),
      fileURL: isImageURL,
    }),
  );
}
