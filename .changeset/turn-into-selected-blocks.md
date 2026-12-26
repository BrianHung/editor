---
"@editor-components/core": patch
"@editor-components/extensions": patch
---

A block selected whole, by its node or as blocks, is its own kind: `isActive` reads every node a selection holds whole rather than only a `NodeSelection`'s, and `activeBlockTypeOf`, the lists' and toggle headings' predicates read the block's first line, so Turn into ticks a selected quote or callout. `collapsibleHeading.set` turns any textblock, code included, as the headings do.
