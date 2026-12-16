---
"@editor-components/core": minor
---

New: `historyTransactions` and `isHistoryTransaction(tr, state)`, beside `remoteTransactions` and `isRemoteTransaction`: whether a transaction undoes or redoes an edit by any history the editor has. `defineHistory` adds prosemirror-history's; an app with prosemirror-history's plugin alone adds `historyTransactions.of(isHistoryTransaction)`.
