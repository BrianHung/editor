---
"@editor-components/table": minor
---

`TableDragProps` extends `DOMAttributes<Element>`, so it can gain handlers without a break. A table can be selected as a node (`allowTableNodeSelection`), for the block actions. A grip's drag finds its lines again by their cells, so another peer's edit mid-drag never moves the wrong row or column, and a press the app's handler prevented starts no drag.
