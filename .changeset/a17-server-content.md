---
"@editor-components/core": minor
"@editor-components/react": minor
---

A server renders the editor's first document, HTML included, so the first paint is the document the editor hydrates to, with no layout shift. Where there is no DOM, `parseContent` (and `createState`'s `content`) reads HTML with linkedom, by the schema's own `parseDOM` rules; a browser build resolves `#server-dom` to a module without it, so linkedom never reaches the client. `Editor.Root` no longer waits for the browser to parse HTML `defaultContent`.
