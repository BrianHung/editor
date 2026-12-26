---
"@editor-components/math": minor
---

Breaking (API freeze, see `docs/api-freeze.md`): the node specs are `mathInlineSpec` and `mathBlockSpec` (were `mathInline` and `mathBlock`). `MathEditing.opened`, a count of openings, is gone: an equation opening in a popover is the `mathOpened` event, heard with `onEffect` or `useEffectListener`, and `MathEditor.Input` starts afresh on it.
