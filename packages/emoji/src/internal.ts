// Package-private: what this package's own `/react` entry shares with its root entry, imported there
// as `#internal` (package.json `imports`). It isn't an export, so it isn't API.
export { emojiCompletionsEnabled, emojiCompletionSource } from "./completions";
export { findEmoji } from "./search";
export { emojiCompletionConfig, emojiConfig, emojiStoreOf, listOptions, suppliedStore } from "./completions";
