import { Priority, defineKeymap, defineNodes, definePlugin, union, withPriority } from "@editor-components/core";
import { imageKeys } from "./keymap";
import { type ImageOptions, imagePlugin } from "./plugin";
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
export { imageKeys } from "./keymap";
export {
  blockImagePoint,
  type ImageOptions,
  imageKey,
  imagePicker,
  imagePlugin,
  imageUploads,
  isImageURL,
  PREVIEW_ATTR,
  readAsDataURL,
  replaceImage,
  uploadImages,
} from "./plugin";
export { type ImageAlign, type ImageAttrs, imageBlock, imageInline } from "./schema";

/**
 * Images: `image_block`, on its own line with an optional caption, and `image_inline`, in a line of
 * text. Pasting or dropping image files uploads them (`options.upload`) and puts them in as blocks,
 * with a placeholder while each uploads; an image's address pasted on an empty line becomes the
 * image. Arrows select an image block whole, Enter in its caption starts the next line, ⌘⌥M goes
 * to and from the caption.
 *
 * The nodes render as plain `<figure>` and `<img>`. For resizing, alignment and the caption's
 * placeholder, add `defineImageViews()` from `@editor-components/image/react`.
 */
export function defineImage(options: ImageOptions = {}) {
  return union(
    defineNodes({ image_block: imageBlock, image_inline: imageInline }),
    // Above the base keys, so Enter in a caption and the arrows around an image come here first.
    withPriority(union(definePlugin(imagePlugin(options)), defineKeymap(imageKeys)), Priority.high),
  );
}
