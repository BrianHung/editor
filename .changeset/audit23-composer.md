---
"@editor-components/composer": minor
---

Breaking (API freeze, see `docs/api-freeze.md`): the key presets (`sendOnEnter`, `sendOnModEnter`, `newLineOnShiftEnter`, `newLineOnEnter`, `cancelOnEscape`, `recallOnArrows`, `editLastOnArrowUp`, `continueListOnSend`) return `Extension<never, never>`.
