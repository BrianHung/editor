/**
 * The shared layer of media blocks (images, videos, embeds): a block selected whole, with a caption,
 * a width and an alignment, a picker for its source, and files that upload into it. Each media
 * package defines its node and adds it with `defineMediaBlock`; the plugin and keys come once.
 */
export {
  defineMediaBlock,
  isFileURL,
  isMedia,
  isSafeMediaSrc,
  type MediaBlockSpec,
  type MediaFileOptions,
  mediaBlocks,
  mediaSource,
  mediaSpec,
} from "./blocks";
export {
  acceptsMediaLink,
  closeMediaPicker,
  editMediaCaption,
  insertMedia,
  openMediaPicker,
  placeMedia,
  removeMedia,
  type SelectedMedia,
  selectedMedia,
  setMediaAlign,
  setMediaAttrs,
  setMediaLink,
  toggleMediaCaption,
} from "./commands";
export { mediaKeys } from "./keymap";
export { pastedURL, pasteURL } from "./paste";
export {
  defineMediaUpload,
  FAILED_ATTR,
  type MediaUpload,
  type MediaUploadProgress,
  mediaInsertPoint,
  mediaKey,
  mediaPicker,
  mediaPlugins,
  mediaUpload,
  mediaUploads,
  onEmptyLine,
  PREVIEW_ATTR,
  PROGRESS_ATTR,
  readAsDataURL,
  replaceMedia,
  retryMediaUpload,
  uploadMedia,
} from "./plugin";
export {
  MEDIA_ALIGNS,
  type MediaAlign,
  type MediaAttrs,
  type MediaPlacement,
  type MediaWidth,
  mediaAttrs,
  mediaPlacement,
  mediaWidthCSS,
  placementOf,
  sizeOf,
  spansWidth,
  widthOf,
} from "./schema";
