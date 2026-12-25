---
"@editor-components/core": minor
"@editor-components/react": minor
"@editor-components/toolbar": minor
"@editor-components/media": minor
"@editor-components/embed": minor
"@editor-components/table-of-contents": minor
---

`contentAttributes.of({ class })` gives the editable element its classes and attributes, fixed or from the state, joined across extensions, in place of a raw plugin's `attributes` prop. An empty `data-*` attribute is kept. Breaking (API freeze): `useCommandState`, `useMenuItems` and their types move to `@editor-components/react`. The per-kind media hooks are gone: `useMediaToolbar("image")` and `useMediaPicker("video")` take the kind, an image's toolbar has `alt` and `setAlt`, and an embed's (`useMediaToolbar(["embed", "bookmark"])`) has `provider`, `convertsTo` and `convert`, from the media spec's new `provider` and `convertsTo`. `useHeadings()` is `useEditorState(tableOfContents.headingsOf)`.
