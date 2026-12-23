---
"@editor-components/core": minor
"@editor-components/extensions": minor
"@editor-components/composer": minor
"@editor-components/mentions": minor
"@editor-components/autocomplete": minor
"@editor-components/block-selection": minor
"@editor-components/collaboration": minor
"@editor-components/math": minor
"@editor-components/review": minor
"@editor-components/media": minor
"@editor-components/markdown": patch
"@editor-components/react": minor
---

Breaking (API freeze, see `docs/api-freeze.md`, "Audit rubric 7"): `Facet.Filled` is gone, and the resolved types are named (`ResolvedComposerSettings`, `ResolvedMentionAttrs`, `ResolvedDateValue`, `ResolvedAutocompletionOptions`). `@editor-components/extensions` has no `./changes`, `./files` or `./scroller` entry: `filePasteHandler` and `fileDropHandler` are core facets. A plugin, keymap or input rule made from the schema or another facet is `facet.compute(deps, fn)`; `of` takes a value, and `PluginSource` is gone. `announcement.of((before, after) => text)` says what a state is once it rests, as the block count and the completion list now do. `history.isolate` makes an undo event of its own, as a picked completion is (`ownUndoEvent`). Two different `mathEditMode` or suggestion-id inputs throw. Folded and block-selected rules are in a last cascade layer, `editor-components.state`. `useEditorView()` returns null outside an editor. New tokens: `--editor-bullet-1`…`-3` and `--editor-number-1`…`-3` for each level's list marker, `--editor-list-marker-width`, and `--editor-menu-item-padding`, `--editor-menu-item-gap`, `--editor-menu-item-font-size` and `--editor-menu-padding` for menus.
