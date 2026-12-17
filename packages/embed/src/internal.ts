// Package-private: what this package's own `/react` and `/markdown` entries and tests share with its root entry, imported
// there as `#internal` (package.json `imports`). It isn't an export, so it isn't API.
export { resolveIn } from "./commands";
export { isBookmarkPending } from "./plugin";
export { bookmarkAttrsOf, embedAttrsOf } from "./schema";
export { bookmarkPicture, embedFrameAttrs, isSafeEmbedSrc, parseEmbedURL, type ResolvedEmbed, resolveEmbed } from "./providers";
