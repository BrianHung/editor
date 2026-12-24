---
"@editor-components/extensions": patch
"@editor-components/composer": patch
"@editor-components/table": patch
"@editor-components/collaboration": patch
---

No console warnings from the editor's own parts. `inactiveSelection` and a composer's `autoFocus` dispatch
after the event or commit that moved focus, not inside React's commit; a table cell names its spans
`colSpan` and `rowSpan`, as React renders them; and `yjsSync` keeps what it drew when the plugins
change, rather than drawing the document again and putting a node selection back as text.
