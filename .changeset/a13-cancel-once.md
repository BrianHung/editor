---
"@editor-components/core": minor
"@editor-components/autocomplete": patch
"@editor-components/find": patch
"@editor-components/comments": patch
---

A change listener's `cancel()` leaves out only that feature's change, in every transaction, and the transaction applies once: a plugin's `apply` asks `isChangeCanceled(tr, key, { value, next, before, after })`, which tells the listeners what it is about to make. Breaking (API freeze): `changeListener`'s `select` reads the plugin's value, `(value, state) => …`, and its `source` option gets the new value. Clicking out of an open `/` list whose close is canceled now moves the caret and leaves the list as it was.
