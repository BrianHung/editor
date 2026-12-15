---
"@editor-components/review": minor
---

Breaking (types): `defineReview()` returns `Extension<never, never>` and `defineSuggestions()` `Extension<never, "insertion" | "deletion" | "modification">`. Recording a composition in the suggest mode now rebases only its own composed steps over a peer's, never taking back or re-applying the peer's steps, so a binding that sends steps never sends a peer's edit back as this user's, a peer's delete over composed text stands, and one undo after a peer's edit takes the composed text back. `proposeEdit` is documented to apply in every mode, `"view"` too.
