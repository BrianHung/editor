---
"@editor-components/collaboration": minor
---

Breaking: Yjs's and Loro's own undo and redo are this editor's edits, no longer remote (`isRemoteTransaction` false, `isHistoryTransaction` true), as y-prosemirror and loro-prosemirror class them: comments report the anchors an undo puts back, and the suggest mode takes back its suggestion. `defineAutomergeSync` marks only the peer's change as remote, not what a plugin view dispatches while it is applied. Every `define*` returns `Extension<never, never>`.
