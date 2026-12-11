/**
 * Media blocks: images, videos and files, and the shared layer under them and embeds. A media block
 * is selected whole and has an optional caption, a width and an alignment, a picker for its source,
 * and files that upload into it. `defineImage`, `defineVideo` and `defineFile` add each kind;
 * `defineMediaBlock` makes a node of your own one.
 */
export {
  defineMediaBlock,
  isFileURL,
  isMedia,
  isSafeMediaSrc,
  type MediaBlockSpec,
  type MediaFileOptions,
  type MediaSize,
  mediaSourceOf,
} from "./blocks";
export {
  acceptsMediaLink,
  closeMediaPicker,
  editMediaCaption,
  editMediaCaptionAt,
  insertMedia,
  type MediaBlockAttrs,
  type MediaBlockAttrsOf,
  openMediaPicker,
  openMediaPickerAt,
  placeMedia,
  removeMedia,
  removeMediaAt,
  type SelectedMedia,
  selectedMediaOf,
  setMediaAlign,
  setMediaAttrs,
  setMediaLink,
  toggleMediaCaption,
} from "./commands";
export { defineFile, type FileAttrs, fileAttrsOf, fileNode } from "./file";
export { defineImage, type ImageAttrs, imageAttrsOf, imageInlineNode, imageNode, insertImageInline } from "./image";
export { pasteURL } from "./paste";
export {
  type MediaAlign,
  type MediaAttrs,
  type MediaWidth,
  mediaAttrs,
  mediaAttrsOf,
  mediaFigureAttrs,
  mediaWidthCSS,
  parseMediaFigure,
  parseSize,
  parseWidth,
  spansWidth,
  uploadAttrs,
} from "./schema";
export { defineUploadPresence, type UploadPresence, type UploadPresenceEntry, type UploadPresenceStatus } from "./presence";
export { mediaPickerOf } from "./state";
export { type MediaUploadState, mediaUploadAt } from "./placeholder";
export { replaceMedia, retryMediaUpload, uploadMedia } from "./upload";
export { defineMediaUpload, type MediaUpload, type MediaUploadOptions, type MediaUploadProgress } from "./uploader";
export { defineVideo, type VideoAttrs, videoAttrsOf, videoNode } from "./video";
