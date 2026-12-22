---
"@editor-components/core": minor
"@editor-components/markdown": minor
"@editor-components/extensions": minor
"@editor-components/find": minor
"@editor-components/block-selection": minor
---

Breaking (API freeze, see `docs/api-freeze.md`, "Freeze round"): `markdownRules` is `markdownRule`. `ResolvedExtension` and `ResolveExtensionOptions` are in `@editor-components/core/binding`, beside `resolveExtension`. `toggleList({ kind })` from `@editor-components/extensions/flat-list` is `flatList.toggle({ kind })`. `heading.toggle({ level })`, `paragraph.set`, `flatList.toggle({ kind })`, `find.open`/`next`/`prev`/`close` and block selection's keys (`blockSelection.toggle`, `selectAll`, `moveUp`, `moveDown`, `extendUp`, `extendDown`) are named commands, so `.keys(keys)` moves them; `BlockType.command` names the one a block type's keys run, and `blockTypesOf` gives its bound key. `Facet.Spec` takes `compare`, and `facet.compute` takes plugin keys among its deps (`ctx.plugin(key)`). `history.join` no longer fakes prosemirror-history's `"appendedTransaction"` meta: undo steps are grouped by a plugin of the history's own, and `history.undoDepth` counts them.
