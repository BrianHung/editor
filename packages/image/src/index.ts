import { defineNodes, definePlugin, Priority, union, withPriority } from "@editor-components/core";
import { defineMediaBlock, mediaKeys } from "@editor-components/media";
import { type ImageOptions, imageDefaults, imagePlugin, isEmbeddableURL } from "./plugin";
import { imageBlock, imageInline } from "./schema";

export {
  closeImagePicker,
  editImageCaption,
  insertImage,
  insertImageInline,
  openImagePicker,
  removeImage,
  type SelectedImage,
  selectedImage,
  setImageAlign,
  setImageAttrs,
  toggleImageCaption,
} from "./commands";
export {
  blockImagePoint,
  type ImageOptions,
  imageDefaults,
  imagePicker,
  imagePlugin,
  imageUploads,
  isEmbeddableURL,
  isImageURL,
  PREVIEW_ATTR,
  readAsDataURL,
  replaceImage,
  uploadImages,
} from "./plugin";
export { type ImageAlign, type ImageAttrs, imageBlock, imageInline } from "./schema";

/** @deprecated The keys come with `defineMediaBlock`; for plain ProseMirror, `mediaPlugins` from `@editor-components/media`. */
export const imageKeys = mediaKeys((node) => node.type.name === "image_block");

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
export function defineImage(options: ImageOptions = {}) {
  const { upload, accept, uploadingLabel } = imageDefaults(options);
  return union(
    defineNodes({ image_block: imageBlock, image_inline: imageInline }),
    defineMediaBlock({
      name: "image_block",
      upload,
      accept,
      uploadingLabel,
      link: (url) => (isEmbeddableURL(url) ? { src: url.trim() } : null),
    }),
    withPriority(definePlugin(imagePlugin()), Priority.high),
  );
}
