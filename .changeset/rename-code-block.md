---
"@editor-components/code-block": minor
---

Breaking (rename pass, see `docs/api-freeze.md`): `codeBlock()` replaces `defineCodeBlock()` and brings its Markdown rules (`codeBlock.markdown({ captions })`); the `/markdown` entry is gone. From `/react`, `codeBlock()` is the feature with its views, in place of `defineCodeBlockViews()`, which are `codeBlock.views(options)`.
