import { type UseMediaPicker, useMediaPicker } from "@editor-components/media/react";
import { defineNodeComponent, type NodeViewComponentProps } from "@editor-components/react";
import type { ComponentType } from "react";
import { FileView } from "./view";

export {
  defaultFileLabels,
  downloadFile,
  FileLabels,
  FileRow,
  type FileStatus,
  type FileUploadProps,
  FileView,
  type UseFileBlock,
  useFileBlock,
} from "./view";

const FILE = ["file"] as const;

/** The file picker open in the nearest `<Editor.Root>`: Upload, or a link to the file. */
export const useFilePicker = (): UseMediaPicker => useMediaPicker(FILE);

/**
 * File blocks drawn with React, on `@editor-components/media/react`: the name and size as a link
 * that downloads the file, the upload's progress, Retry when it failed, and a button to choose a
 * file for an empty block. Pass a view of your own (built on `useFileBlock`) to draw it your way.
 * Add with `defineFile()`; build the picker from `useFilePicker`.
 */
export function defineFileViews(view: ComponentType<NodeViewComponentProps> = FileView) {
  return defineNodeComponent("file", view);
}
