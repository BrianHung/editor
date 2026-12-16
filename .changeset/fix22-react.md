---
"@editor-components/react": patch
---

Under `Editor.Provider`, a part's `useCompartment` value is swapped in again when the owner sets a new state. A `render` element's prop given as `undefined` no longer erases the part's. A meta-only transaction made from the state the view shows keeps the newest stored marks.
