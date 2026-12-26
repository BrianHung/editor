---
"@editor-components/collaboration": minor
---

New: `defineYjsSync(fragment, options?)`, `defineLoroSync(options)` and `defineAutomergeSync({ handle, path, adapter })`, each a binding's sync with its own remote test, so apps no longer write `remoteTransactions` themselves, and an Automerge peer's change is known as remote.
