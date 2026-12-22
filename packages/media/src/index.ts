/**
 * Media blocks: images, videos and files, and the shared layer under them and embeds. A media block
 * is selected whole and has an optional caption, a width and an alignment, a picker for its source,
 * and files that upload into it. `image`, `video` and `file` add each kind;
 * `mediaBlock` makes a node of your own one.
 */
export { mediaBlock } from "./blocks";
export {
  type MediaBlockAttrs,
  type MediaBlockAttrsOf,
  type SetMediaAttrsOptions,
  type SetMediaLinkOptions,
  insertImageInline,
} from "./commands";
export { file } from "./file";
export type { FileAttrs } from "./file-schema";
export { image } from "./image";
export type { ImageAttrs } from "./image-schema";
export type { MediaBlockSpec, MediaFileOptions, MediaMeasureOptions, MediaSize } from "./spec";
export type { MediaAlign, MediaAttrs, MediaWidth } from "./schema";
export { uploadPresence, type UploadPresence, type UploadPresenceEntry, type UploadPresenceStatus } from "./upload";
export { mediaUpload, type MediaUpload, type MediaUploadOptions, type MediaUploadProgress } from "./upload";
export { video } from "./video";
export type { VideoAttrs } from "./video-schema";
