import { union } from "@editor-components/core";
import { type MediaFileOptions, image as baseImage } from "@editor-components/media";
import type { MediaViewsOptions } from "./views";
import { ImageView } from "./image-view";
import { nodeComponents } from "@editor-components/core/binding";

/** `image()` from the root entry, drawn with React (`image.views`). */
export function image(options: MediaFileOptions & MediaViewsOptions = {}) {
  return union(baseImage(options), image.views(options));
}

/**
 * Images drawn with React: `ImageView`, or a view of your own (`component`) built on `MediaBlock`'s
 * parts. Build the toolbar and picker from `useImageToolbar` and
 * `useImagePicker`. Images in a line keep their plain `<img>`.
 */
image.views = ({ component = ImageView }: MediaViewsOptions = {}) => nodeComponents.of({ image: component });
