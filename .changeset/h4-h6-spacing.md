---
"@editor-components/react": minor
---

content.css: h4, h5 and h6 have room of their own above them instead of h3's: `--editor-h4-margin-start` to `--editor-h6-margin-start` (each 1em of its own size, as before), and at the top level `--editor-h4-padding-start` to `--editor-h6-padding-start` (unset, to `--editor-block-padding-block`). A style that sets h3's tokens, as the Notion style does, no longer moves h4 to h6 with them.
