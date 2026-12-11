---
"@editor-components/react": patch
---

content.css: with `--editor-heading-letter-spacing` unset, a heading inherits its text's letter-spacing, however that was set (the `--editor-letter-spacing` token, as before, or a class of yours on the editor), so it no longer needs `letter-spacing: inherit` by hand.
