// Package-private: what this package's own `/react` and `/markdown` entries share with its root
// entry, imported there as `#internal` (package.json `imports`). It isn't an export, so it isn't API.
export { languageLabel, normalizeLanguage } from "./languages";
export { clearCodeCaptionFocus, codeCaptionFocusOf } from "./options";
