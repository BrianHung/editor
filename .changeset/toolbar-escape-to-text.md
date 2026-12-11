---
"@editor-components/react": minor
---

Escape in a toolbar's block menu (Turn into, List) puts focus back in the text however the menu was opened, as in Notion, so the next Escape closes the toolbar over the selection and selects the block: two presses, not three. `BlockMenu`'s `escapeTo` now defaults to `"text"`; pass `"button"` for a toolbar that stays, where Escape in a menu the keys opened goes back to its button.
