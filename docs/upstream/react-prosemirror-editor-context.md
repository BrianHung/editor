# Draft: a way to ask whether a component is inside a `<ProseMirror>`

Not filed; filing needs the user's yes. For `handlewithcare/react-prosemirror`, against 4.0.2.
`packages/react/src/rpm.ts` is the one place that asks today, and `packages/react/test/rpm.test.tsx`
holds it to the release installed.

---

**Title:** Export a hook (or the context) that answers null outside a `<ProseMirror>`

### What happens

A component library's parts (a toolbar button, a menu) also serve fields of their own, outside any
editor. They need to know whether a `<ProseMirror>` is above them, once, as they mount. The exported
hooks can't say: `useEditorStateSelector`, `useEditorEffect` and `useEditorEventCallback` throw a
`TypeError` outside one (they destructure a null context), `useIsEditorStatic` answers `false` both
outside and in an editable view, and `useEditorState` answers null outside but re-renders its caller
on every state change.

### Ask

Either of:

- `useEditorContextOrNull()`: `EditorContext`'s value, or null outside a `<ProseMirror>`;
- `EditorContext` exported, as `reactKeysPluginKey` is.

Either keeps the caller's renders to the ones it selects, and makes "outside an editor" an answer
rather than an error.
