---
"@editor-components/math": minor
---

Breaking (rename pass, see `docs/api-freeze.md`): `math()` replaces `defineMath()` and brings its Markdown rules (`math.markdown`); the `/markdown` entry is gone. From `/react`, `math()` is the feature with its views, in place of `defineMathViews()`.
