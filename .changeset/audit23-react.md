---
"@editor-components/react": minor
---

Breaking (API freeze, see `docs/api-freeze.md`): `Editor.Root`'s `onStateChange(state, transactions)` gets every transaction that made the state, the dispatched one and those plugins appended, rather than the dispatched one alone.
