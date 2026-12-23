---
"@editor-components/autocomplete": patch
"@editor-components/basic": patch
"@editor-components/block-handle": patch
"@editor-components/block-ids": patch
"@editor-components/block-selection": patch
"@editor-components/character-count": patch
"@editor-components/code-block": patch
"@editor-components/code-highlights": patch
"@editor-components/collaboration": patch
"@editor-components/comments": patch
"@editor-components/composer": patch
"@editor-components/core": minor
"@editor-components/embed": patch
"@editor-components/emoji": patch
"@editor-components/extensions": patch
"@editor-components/find": patch
"@editor-components/link-popover": patch
"@editor-components/markdown": patch
"@editor-components/math": patch
"@editor-components/media": patch
"@editor-components/mentions": patch
"@editor-components/mermaid": patch
"@editor-components/message": patch
"@editor-components/page": patch
"@editor-components/react": patch
"@editor-components/review": patch
"@editor-components/table": patch
"@editor-components/table-of-contents": patch
"@editor-components/toolbar": patch
---

Every optional option and prop accepts `undefined` (`?: T | undefined`, as Base UI types its props), so a caller with `exactOptionalPropertyTypes` can forward one it was given; the repository now compiles with that flag. Core adds `Filled<T>`, the options a facet's `combine` gives back with every one set: `Required` without the `undefined` an option may be passed as.
