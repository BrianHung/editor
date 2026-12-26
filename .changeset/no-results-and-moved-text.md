---
"@editor-components/autocomplete": patch
"@editor-components/react": patch
---

A query that matches nothing is announced ("Blocks, no results") whether or not the list stays
open for it (`keepEmpty`); a list closed by Escape, a pick or the cursor leaving goes quiet as
before. `Editor.Content` keeps its element described by the view's document after react-prosemirror
makes a new view for it (text moved within its Root), so a click below an empty box's line no
longer throws "Position -1 out of range".
