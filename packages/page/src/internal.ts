// Package-private: what this package's own `/markdown` entry shares with its root entry, imported
// there as `#internal` (package.json `imports`). It isn't an export, so it isn't API.
export { DEFAULT_PAGE_ATTRS, isPageAttr, PAGE_ATTR_NAMES } from "./attrs";
