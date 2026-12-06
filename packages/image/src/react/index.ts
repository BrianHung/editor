import { defineNodeComponent } from "@editor-components/react";
import { ImageBlockView } from "./view";

export { isEmbeddableURL, type UseImagePicker, type UseImageToolbar, useImagePicker, useImageToolbar } from "./hooks";
export { defaultImageLabels, ImageBlockView, ImageLabels, MIN_IMAGE_WIDTH } from "./view";

/**
 * Image blocks drawn with React, on `@editor-components/media/react`: side handles to resize, the
 * caption's placeholder, and a button to choose an image for an empty block. Add with
 * `defineImage()`; build the toolbar and picker from `useImageToolbar` and `useImagePicker`. Inline
 * images keep their plain `<img>`.
 */
export function defineImageViews() {
  return defineNodeComponent("image_block", ImageBlockView);
}
