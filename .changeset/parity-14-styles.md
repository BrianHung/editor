---
"@editor-components/react": patch
"@editor-components/extensions": patch
---

A plain flat-list item (the line Shift+Tab leaves holding the blocks after it) stays flush with the blocks beside it where a style boxes its markers (`--editor-list-markers: boxed`, as the Notion style does), as Notion puts it; the blocks under it are still in by a list's indent. `base.css` keeps ProseMirror's separator image inline over a reset's `img` rule (Tailwind's preflight makes images blocks), so the caret after a chip that ends a line stays on that line. The Claude style no longer colours code in the prompt box: claude.ai draws it in One Dark's plain grey.
