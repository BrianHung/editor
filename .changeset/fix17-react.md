---
"@editor-components/react": patch
---

`useCompartment` stacks: when the latest component holding a compartment unmounts, the one before it holds it again, not the tree. `Part` keeps one merged ref while its refs are the same, so it is no longer detached and reattached every render. `useCopy` sets no state and starts no timer once unmounted.

`keepFocus(onMouseDown?)`: an `onMouseDown` for a press that leaves focus and the selection in the text, which the code block's, composer's and autocomplete's buttons now share.
