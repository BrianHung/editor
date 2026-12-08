---
"@editor-components/react": patch
---

The block menu's search field is Base UI's `Menu.Input`, beside the menu rather than inside it: the popup is a dialog holding the searchbox and the `menu` list. Focus stays in the field while the arrows move the highlight, Enter picks the highlighted row, → opens Turn into, Color or Language, and Escape closes back to the text. While searching, the kinds Turn into offers are rows of their own, the first match highlighted. The Language submenu filters the same way. `editor-menu` adds `useMenuFilter`, and a filtered menu's row the keys highlight takes the keys' look (`data-keys`).
