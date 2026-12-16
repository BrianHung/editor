---
"@editor-components/collaboration": minor
---

Breaking (API freeze, see `docs/api-freeze.md`): a Yjs or Loro undo is this editor's (`isHistoryTransaction`) only when this editor's own undo manager runs it; another editor's undo on the same document is a peer's change. An app's undo in comment or view mode keeps the editor in step with the document. `defineCollaborationCursors` returns `Extension<never, never>`.
