---
"@editor-components/find": patch
"@editor-components/react": minor
---

Find: ⌘G and ⇧⌘G from the text bring the match into view below a find bar over the text (its scroller's scroll padding), in ProseMirror's place, which scrolled it to the frame's top edge, under the bar. `--editor-find-inset` sets how far the registry's find bar sits in from the top right corner of the frame the text scrolls in (8px; Notion's style 16px), where it used to sit against the editor's right edge; it stays inside that frame, in by the inset on each side, on a phone too. A query whose only match the selection starts inside of now selects it, where it found none.
