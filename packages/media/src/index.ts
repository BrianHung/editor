/**
 * Media blocks: images, videos and files, and the shared layer under them and embeds. A media block
 * is selected whole and has an optional caption, a width and an alignment, a picker for its source,
 * and files that upload into it. `image`, `video` and `file` add each kind;
 * `mediaBlock` makes a node of your own one.
 */
export { mediaBlock, isSafeMediaSrc } from "./blocks";
export {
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
  setMediaAlign,
  setMediaAttrs,
  type SetMediaAttrsOptions,
  type SetMediaLinkOptions,
  setMediaLink,
  toggleMediaCaption,
} from "./commands";
export { file, type FileAttrs } from "./file";
export { image, type ImageAttrs, insertImageInline } from "./image";
export { pasteMediaURL } from "./paste";
export type { MediaBlockSpec, MediaFileOptions, MediaMeasureOptions, MediaSize } from "./spec";
export {
  type MediaAlign,
  type MediaAttrs,
  type MediaWidth,
  mediaAttrs,
  mediaAttrsOf,
  mediaFigureAttrs,
  parseMediaAlign,
  parseMediaFigure,
  parseMediaSize,
  parseMediaWidth,
  uploadAttrs,
} from "./schema";
export { defineUploadPresence, type UploadPresence, type UploadPresenceEntry, type UploadPresenceStatus } from "./upload";
export { replaceMedia, retryMediaUpload, uploadMedia } from "./upload";
export { mediaUpload, type MediaUpload, type MediaUploadOptions, type MediaUploadProgress } from "./upload";
export { video, type VideoAttrs } from "./video";
