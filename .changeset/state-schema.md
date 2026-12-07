---
"@editor-components/core": minor
"@editor-components/react": minor
---

`createState(extension, { schema })` and `Editor.Root`'s `schema` use a schema you give rather than one made from the extension, so a CRDT binding's document and node types are the editor's own.
