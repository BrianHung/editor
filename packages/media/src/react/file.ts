import { union } from "@editor-components/core";
import { file as baseFile, type MediaFileOptions } from "@editor-components/media";
import type { MediaViewsOptions } from "./views";
import { FileView } from "./file-view";
import { nodeComponents } from "@editor-components/core/binding";

/** `file()` from the root entry, drawn with React (`file.views`). */
export function file(options: MediaFileOptions & MediaViewsOptions = {}) {
  return union(baseFile(options), file.views(options));
}

/**
 * File blocks drawn with React: `FileView`, or a view of your own (`component`) built on
 * `MediaBlock`'s parts (`MediaBlock.FileRow` among them) and `useFileBlock`. Build the picker from `useFilePicker`.
 */
file.views = ({ component = FileView }: MediaViewsOptions = {}) => nodeComponents.of({ file: component });
