---
"@editor-components/review": patch
---

Suggest mode: undo works after a prosemirror-collab peer's edit (the library's empty mark steps are dropped before a rebase can drop history's event with them); a composition over a selection is recorded in place, during a collab rebase is still recorded, and keeps deleted what a peer deleted meanwhile; an edit beside a break begun in a struck block no longer leaves an extra paragraph on rejecting; settling blocks a break joins no longer throws.
