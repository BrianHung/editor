---
"@editor-components/extensions": patch
---

Enter on an empty line that is a later child of a list item (a toggle's body, a line under a nested item) no longer lifts the whole item out: it leaves that line, as ProseMirror's `splitListItem` does, and the item keeps its title.
