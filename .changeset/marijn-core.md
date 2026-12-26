---
"@editor-components/core": minor
"@editor-components/media": patch
---

Breaking (see `docs/api-freeze.md`, Marijn round): `Effect` and `EffectType` are classes with `Effect.define(spec)`; `Facet.define()` and `Compartment.define(name)` are the primitives, their constructors private. A named command moves to other keys with `command.keys(keys)` (was `.bind(keys)`, which hid `Function.prototype.bind`). `effectOf` is `effectValues(tr, type).at(-1)`, `pluginViewOf(view, p)` is `p.get(view)`, the `facets` object is gone: its facets are exported themselves, named for one input (`plugins`, `keymap`, `inputRule`, `nodeViews`, `nodeAttr`, `dispatchFilter`, `blockMarks`, `nodeSpecs`, `markSpecs`, `nodeComponents`, `markComponents`), and `transactionListeners` is `transactionListener`, and `StateLike` and `wrapIn` are gone. Helpers the packages share moved to `@editor-components/core/internal`. `new ViewPlugin(create)` is `ViewPlugin.define(create)`.
