---
"@editor-components/react": patch
---

content.css: `--editor-letter-spacing: initial` unsets the text's letter-spacing, so it keeps its surroundings', as `--editor-heading-letter-spacing` left unset already does for headings. The default, `normal`, is unchanged.
