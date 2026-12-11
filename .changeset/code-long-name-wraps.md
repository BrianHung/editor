---
"@editor-components/react": patch
---

content.css: with `--editor-code-white-space: pre-wrap`, a name longer than a code block's column wraps inside it instead of widening the code and making the block scroll, on a phone too, with no `width: auto` of your own. Code may break a word anywhere, so its least width no longer holds the longest name; with `pre`, the default, nothing changes.
