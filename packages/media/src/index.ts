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
  isSafeFileSrc,
  isSafeMediaSrc,
  type MediaBlockSpec,
  type MediaFileOptions,
  type MediaSize,
  mediaSource,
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
export { defineFile, type FileAttrs, fileAttrsOf, fileNameOf, fileNode, formatFileSize, insertFile, setFileAttrs } from "./file";
export { defineImage, type ImageAttrs, imageInlineNode, imageNode, insertImage, insertImageInline, isImageSrc, isImageURL, setImageAttrs } from "./image";
export { pastedURL, pasteURL } from "./paste";
export {
  MEDIA_ALIGNS,
  type MediaAlign,
  type MediaAttrs,
  type MediaWidth,
  mediaAttrs,
  mediaFigureAttrs,
  mediaWidthCSS,
  parseMediaFigure,
  parseSize,
  parseWidth,
  spansWidth,
  uploadAttrs,
} from "./schema";
export { mediaPicker } from "./state";
export {
  defineMediaUpload,
  type MediaUpload,
  type MediaUploadOptions,
  type MediaUploadProgress,
  type MediaUploadState,
  mediaUploadAt,
  replaceMedia,
  retryMediaUpload,
  uploadMedia,
} from "./upload";
export { defineVideo, insertVideo, isVideoURL, setVideoAttrs, type VideoAttrs, videoNode } from "./video";
