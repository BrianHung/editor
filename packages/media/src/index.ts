/**
 * Media blocks: images, videos and files, and the shared layer under them and embeds. A media block
 * is selected whole and has an optional caption, a width and an alignment, a picker for its source,
 * and files that upload into it. `image`, `video` and `file` add each kind;
 * `mediaBlock` makes a node of your own one.
 */
export { mediaBlock } from "./blocks";
export type { MediaBlockAttrs, MediaBlockAttrsOf, SetMediaAttrs, SetMediaAttrsOptions, SetMediaLinkOptions } from "./commands";
export type { MediaPicker } from "./picker";
export { file } from "./file";
export type { FileAttrs } from "./file";
export { image } from "./image";
export type { ImageAttrs } from "./image";
export type { MediaBlockSpec, MediaFileOptions, MediaMeasureOptions, MediaSize } from "./schema";
export type { MediaAlign, MediaAttrs, MediaFigureAttrs, MediaWidth } from "./schema";
export type { MediaResizeSide } from "./resize";
export { uploadPresence, type UploadPresence, type UploadPresenceEntry, type UploadPresenceStatus } from "./uploader";
export { mediaUpload, type MediaUploader, type MediaUploadOptions, type MediaUploadProgress } from "./uploader";
export { video } from "./video";
export type { VideoAttrs } from "./video";
